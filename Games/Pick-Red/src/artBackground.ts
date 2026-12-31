import type { CSSProperties } from 'react';

/**
 * Resolve an asset stored in `public/` relative to `document.baseURI` so it works
 * cleanly in dev, preview, and bundled `dist/` under any subpath without relying
 * on broken CSS `./` or root `/` URLs.
 */
export function publicAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(clean, document.baseURI).href;
    } catch {
      // Fall through to Vite BASE_URL below.
    }
  }
  return `${import.meta.env.BASE_URL}${clean}`;
}

/** Taiwanese crimson-lacquer × jade-silk title backdrop showcasing `title-bg.jpg`. */
export function titleBackgroundStyle(): CSSProperties {
  const bgUrl = publicAssetUrl('title-bg.jpg');
  return {
    backgroundColor: '#100a0c',
    backgroundImage: [
      'radial-gradient(ellipse 85% 58% at 50% 8%, rgba(127, 29, 45, 0.34) 0%, rgba(10, 22, 18, 0.72) 56%, rgba(8, 12, 11, 0.94) 100%)',
      'linear-gradient(180deg, rgba(16, 10, 12, 0.42) 0%, rgba(10, 20, 17, 0.72) 55%, rgba(8, 13, 12, 0.92) 100%)',
      `url("${bgUrl}")`,
    ].join(', '),
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  };
}

/** Luxury jade-silk parlor table felt with warm lacquer edge vignette. */
export function feltBackgroundStyle(): CSSProperties {
  const feltUrl = publicAssetUrl('felt.jpg');
  return {
    backgroundColor: '#071b14',
    backgroundImage: [
      'radial-gradient(ellipse 88% 72% at 50% 42%, rgba(16, 62, 46, 0.30) 0%, rgba(6, 22, 16, 0.70) 82%, rgba(18, 8, 12, 0.84) 100%)',
      `url("${feltUrl}")`,
    ].join(', '),
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}
