/**
 * Resolve an asset under `public/` against `document.baseURI` so bundled CSS/JS
 * builds work reliably under any deployment sub-path (never hardcoded `/` or `./`).
 */
export function resolvePublicAsset(path: string): string {
  const clean = path.replace(/^\/+/, '');
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(clean, document.baseURI).href;
    } catch {
      // Fall back to Vite BASE_URL when document.baseURI is non-hierarchical.
    }
  }
  return `${import.meta.env.BASE_URL}${clean}`;
}
