const PINATA_GATEWAY_HOST = 'pink-quick-lizard-297.mypinata.cloud';

export function optimizedImageUrl(src: string, width: number, quality = 80) {
  try {
    const url = new URL(src);
    if (url.hostname !== PINATA_GATEWAY_HOST) return src;

    url.searchParams.set('img-width', String(width));
    url.searchParams.set('img-quality', String(quality));
    url.searchParams.set('img-format', 'webp');
    return url.toString();
  } catch {
    return src;
  }
}

export function optimizedImageSrcSet(src: string, widths: number[], quality = 80) {
  return widths
    .map(width => `${optimizedImageUrl(src, width, quality)} ${width}w`)
    .join(', ');
}

// The starry backdrop is shown dimmed with a blend mode, so a light, small version is indistinguishable
// from the original (4 MB PNG) and about a third the size of the old 1920 px file.
const STARRY_SOURCE = 'https://pink-quick-lizard-297.mypinata.cloud/ipfs/bafybeido2glqw574c5kxquhgythghbnchqibzbvvr6exxshlfve5ldsnd4';
export const starryBackgroundUrl = () => optimizedImageUrl(STARRY_SOURCE, 1440, 40);
