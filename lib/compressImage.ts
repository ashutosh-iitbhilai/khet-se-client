import { insertExifSegment, readExifSegment, resetOrientation } from './jpegExif';

/**
 * Makes a phone photo small enough to upload quickly and within the size limits: longest side
 * at most `maxSide` px, JPEG at `quality`. A 12–50 MP camera photo (8–20 MB) becomes ~0.4–1 MB.
 * The GPS position and date taken are kept (see jpegExif). Anything that can't be decoded here
 * (an unusual format, a very old browser) is returned unchanged.
 */
export async function compressImage(file: File, { maxSide = 2048, quality = 0.82, keepBelowBytes = 1_200_000 } = {}): Promise<File> {
  if (!file.type.startsWith('image/') || /gif|svg/.test(file.type)) return file;
  if (typeof document === 'undefined') return file;

  const src = URL.createObjectURL(file);
  try {
    const img = await loadImage(src);
    // Modern browsers report the size with the EXIF rotation already applied.
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return file;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    // Already small: send the original untouched.
    if (scale === 1 && file.size <= keepBelowBytes && /jpe?g|webp/.test(file.type)) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    canvas.width = canvas.height = 0; // free the pixels now: phones are short of memory
    if (!blob || blob.size >= file.size) return file;

    let bytes: Uint8Array = new Uint8Array(await blob.arrayBuffer());
    if (/jpe?g/.test(file.type)) {
      // The Exif block sits near the start of the file; reading only that much saves memory.
      const exif = readExifSegment(new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer()));
      if (exif) bytes = insertExifSegment(bytes, resetOrientation(exif));
    }
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([bytes as BlobPart], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(src);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read this photo'));
    img.src = src;
  });
}
