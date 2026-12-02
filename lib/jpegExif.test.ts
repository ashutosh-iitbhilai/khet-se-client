import { describe, expect, it } from 'vitest';
import { insertExifSegment, readExifSegment, resetOrientation } from './jpegExif';

/** APP1 Exif segment with IFD0 = [Orientation = `orientation`, GPS IFD pointer], in either byte order. */
function exifSegment(orientation: number, little = true) {
  const tiff: number[] = [];
  const u16 = (v: number) => (little ? [v & 0xff, v >> 8] : [v >> 8, v & 0xff]);
  const u32 = (v: number) => (little ? [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >>> 24] : [v >>> 24, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]);
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  // IFD0: 2 entries
  tiff.push(...u16(2));
  tiff.push(...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0); // Orientation SHORT
  tiff.push(...u16(0x8825), ...u16(4), ...u32(1), ...u32(38)); // GPS IFD pointer
  tiff.push(...u32(0)); // no next IFD
  // GPS IFD at 38: GPSLatitudeRef = "N"
  tiff.push(...u16(1), ...u16(0x0001), ...u16(2), ...u32(2), 0x4e, 0, 0, 0, ...u32(0));
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 0xff, ...body]);
}

const SOI = [0xff, 0xd8];
const JFIF = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00];
const SCAN = [0xff, 0xda, 0x00, 0x04, 0x11, 0x22, 0x33, 0x44, 0xff, 0xd9];

describe('keeping a photo’s EXIF when it is made smaller', () => {
  it('finds the Exif segment, even after a JFIF header', () => {
    const seg = exifSegment(6);
    expect(readExifSegment(new Uint8Array([...SOI, ...seg, ...SCAN]))).toEqual(seg);
    expect(readExifSegment(new Uint8Array([...SOI, ...JFIF, ...seg, ...SCAN]))).toEqual(seg);
    expect(readExifSegment(new Uint8Array([...SOI, ...JFIF, ...SCAN]))).toBeNull();
    expect(readExifSegment(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull(); // PNG
    // Cut short (only the start of the file was read): no partial segment.
    expect(readExifSegment(new Uint8Array([...SOI, ...seg.slice(0, 20)]))).toBeNull();
  });

  it('marks the photo upright and changes nothing else (GPS stays)', () => {
    for (const little of [true, false]) {
      const seg = exifSegment(6, little);
      const fixed = resetOrientation(seg);
      const diff = [...fixed].map((b, i) => (b === seg[i] ? -1 : i)).filter((i) => i >= 0);
      expect(diff.length).toBe(1); // only the orientation value byte
      const view = new DataView(fixed.buffer);
      expect(view.getUint16(10 + 8 + 2 + 8, little)).toBe(1);
      expect(seg[10 + 8 + 2 + 8 + (little ? 0 : 1)]).toBe(6); // the original is not modified
      expect([...fixed]).toContain(0x4e); // GPSLatitudeRef "N"
    }
  });

  it('puts the segment into the new JPEG where readers find it', () => {
    const seg = resetOrientation(exifSegment(8));
    const plain = new Uint8Array([...SOI, ...SCAN]);
    const withJfif = new Uint8Array([...SOI, ...JFIF, ...SCAN]);
    const a = insertExifSegment(plain, seg);
    expect([...a.slice(0, 2)]).toEqual(SOI);
    expect(readExifSegment(a)).toEqual(seg);
    const b = insertExifSegment(withJfif, seg);
    expect([...b.slice(2, 2 + JFIF.length)]).toEqual(JFIF); // JFIF stays first
    expect(readExifSegment(b)).toEqual(seg);
    expect(b.length).toBe(withJfif.length + seg.length);
    expect([...b.slice(-SCAN.length)]).toEqual(SCAN);
    expect(insertExifSegment(new Uint8Array([1, 2, 3]), seg)).toEqual(new Uint8Array([1, 2, 3]));
  });
});
