// Client-side image preparation before upload: downscale to 2400px, re-encode
// large PNG/JPEG as WebP (this also strips EXIF), keep GIF/AVIF/WebP untouched.
const MAX_EDGE = 2400;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

export interface PreparedImage { blob: Blob; width: number | null; height: number | null }

export const IMAGE_ACCEPT = ACCEPTED.join(',');

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Use a JPEG, PNG, WebP, GIF or AVIF image');

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Format the browser cannot decode: upload as is if the size allows.
  }
  const width = bitmap?.width ?? null;
  const height = bitmap?.height ?? null;

  const reencode = bitmap && (file.type === 'image/jpeg' || file.type === 'image/png') &&
    (file.size > 300 * 1024 || Math.max(bitmap.width, bitmap.height) > MAX_EDGE);

  if (bitmap && reencode) {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
    const webp = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.86));
    bitmap.close();
    if (webp && webp.type === 'image/webp' && (webp.size < file.size || scale < 1)) {
      if (webp.size > MAX_UPLOAD_BYTES) throw new Error('Image is still larger than 10 MB after compression');
      return { blob: webp, width: w, height: h };
    }
  } else {
    bitmap?.close();
  }

  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Image is larger than 10 MB');
  return { blob: file, width, height };
}
