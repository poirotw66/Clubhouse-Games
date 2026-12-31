import type { CSSProperties } from 'react';

/**
 * Resolve a file under `public/` relative to `document.baseURI` so bundled assets
 * work identically from dev server, root deploy, or nested sub-paths (never broken `/` or `./`).
 */
export function publicAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(clean, document.baseURI).href;
    } catch {
      /* fall through to Vite BASE_URL */
    }
  }
  return `${import.meta.env.BASE_URL}${clean}`;
}

/** Title screen backdrop from the Macau/Taipei VIP lounge cover art. */
export function titleBackgroundStyle(): CSSProperties {
  return {
    backgroundColor: '#04110d',
    backgroundImage: [
      'radial-gradient(ellipse 88% 58% at 50% 6%, rgba(16, 68, 50, 0.32), rgba(4, 15, 12, 0.86) 72%)',
      'linear-gradient(180deg, rgba(4, 14, 11, 0.30) 0%, rgba(4, 13, 10, 0.70) 56%, rgba(3, 10, 8, 0.94) 100%)',
      `url("${publicAssetUrl('title-bg.jpg')}")`,
    ].join(', '),
    backgroundPosition: 'center top',
    backgroundRepeat: 'no-repeat',
    backgroundSize: 'cover',
  };
}

/** VIP emerald baize table felt with warm casino-lamp spotlight overlay. */
export function feltBackgroundStyle(): CSSProperties {
  return {
    backgroundColor: '#062018',
    backgroundImage: [
      'radial-gradient(ellipse 78% 66% at 50% 42%, rgba(28, 104, 74, 0.22) 0%, rgba(4, 24, 17, 0.66) 76%, rgba(2, 13, 10, 0.86) 100%)',
      `url("${publicAssetUrl('felt.jpg')}")`,
    ].join(', '),
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}
