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

// Cover images are always 2:1 (target 2160x1080): crop from the centre to that
// ratio, never upscale, and re-encode as WebP (which also strips EXIF). An
// animated GIF becomes a still, because cropping cannot keep the animation.
export const COVER_WIDTH = 2160;
export const COVER_HEIGHT = 1080;

export async function prepareCover(file: File): Promise<PreparedImage> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Use a JPEG, PNG, WebP, GIF or AVIF image');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This browser cannot read that image. Try a JPEG or PNG.');
  }

  // Largest 2:1 rectangle centred in the source.
  const cropW = bitmap.width / bitmap.height >= 2 ? bitmap.height * 2 : bitmap.width;
  const cropH = cropW / 2;
  const sx = (bitmap.width - cropW) / 2;
  const sy = (bitmap.height - cropH) / 2;

  const outW = Math.min(COVER_WIDTH, Math.round(cropW));
  const outH = Math.round(outW / 2);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, cropW, cropH, 0, 0, outW, outH);
  bitmap.close();

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.88));
  if (!blob || blob.type !== 'image/webp') throw new Error('Could not process the cover image');
  if (blob.size > MAX_UPLOAD_BYTES) throw new Error('Cover image is larger than 10 MB after processing');
  return { blob, width: outW, height: outH };
}

// Avatars are square: crop from the centre and keep them small (max 512px).
export async function prepareAvatar(file: File): Promise<PreparedImage> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Use a JPEG, PNG, WebP, GIF or AVIF image');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This browser cannot read that image. Try a JPEG or PNG.');
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(512, side);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.9));
  if (!blob || blob.type !== 'image/webp') throw new Error('Could not process the avatar');
  return { blob, width: out, height: out };
}
