/**
 * Resolve public assets safely under any subpath (local dev, dist/, GitHub Pages).
 */
export function publicAsset(relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(clean, document.baseURI).href;
    } catch {
      // Fallback below
    }
  }
  const base = import.meta.env.BASE_URL || './';
  return `${base.endsWith('/') ? base : `${base}/`}${clean}`;
}
