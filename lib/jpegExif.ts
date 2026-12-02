/**
 * Keeps a photo's EXIF block (GPS position, date taken) when the photo is made smaller in the
 * browser. A canvas re-encode drops all metadata, and the server needs the GPS tag to check that
 * a farm or produce photo was taken at the farm (photo-geo.service).
 *
 * Plain byte handling, no library: find the APP1 "Exif" segment in the original JPEG, set its
 * orientation to "normal" (the browser has already turned the pixels upright), and put it into
 * the new JPEG right after the start marker (and after a JFIF APP0, if there is one).
 */

const EXIF_ID = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"

/** The whole APP1 Exif segment (marker, length and data) of a JPEG, or null. */
export function readExifSegment(jpeg: Uint8Array): Uint8Array | null {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
  let i = 2;
  while (i + 4 <= jpeg.length && jpeg[i] === 0xff) {
    const marker = jpeg[i + 1]!;
    if (marker === 0xda || marker === 0xd9) break; // image data / end: no more headers
    const len = (jpeg[i + 2]! << 8) | jpeg[i + 3]!;
    if (len < 2) break;
    if (marker === 0xe1 && EXIF_ID.every((b, k) => jpeg[i + 4 + k] === b)) {
      return i + 2 + len <= jpeg.length ? jpeg.slice(i, i + 2 + len) : null;
    }
    i += 2 + len;
  }
  return null;
}

/** A copy of an Exif segment with the Orientation tag (0x0112) set to 1 (upright). */
export function resetOrientation(segment: Uint8Array): Uint8Array {
  const out = segment.slice();
  const tiff = 10; // FF E1, 2 length bytes, "Exif\0\0"
  if (out.length < tiff + 8) return out;
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const little = out[tiff] === 0x49; // "II" little-endian, "MM" big-endian
  const ifd0 = tiff + view.getUint32(tiff + 4, little);
  if (ifd0 + 2 > out.length) return out;
  const count = view.getUint16(ifd0, little);
  for (let e = 0; e < count; e++) {
    const at = ifd0 + 2 + e * 12;
    if (at + 12 > out.length) break;
    if (view.getUint16(at, little) === 0x0112) view.setUint16(at + 8, 1, little);
  }
  return out;
}

/** The JPEG with the Exif segment inserted after SOI (and after a leading JFIF APP0). */
export function insertExifSegment(jpeg: Uint8Array, segment: Uint8Array): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg;
  let at = 2;
  if (jpeg[2] === 0xff && jpeg[3] === 0xe0) at = 4 + ((jpeg[4]! << 8) | jpeg[5]!);
  const out = new Uint8Array(jpeg.length + segment.length);
  out.set(jpeg.subarray(0, at), 0);
  out.set(segment, at);
  out.set(jpeg.subarray(at), at + segment.length);
  return out;
}
