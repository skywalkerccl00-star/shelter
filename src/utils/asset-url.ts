/**
 * Resolves a public asset path relative to Vite's BASE_URL (so deployments at `/`
 * and subpaths like `https://user.github.io/repo/` both load assets reliably).
 */
export function resolvePublicAsset(path: string): string {
  const clean = path.replace(/^\/+/, '');
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  const normBase = base.endsWith('/') ? base : `${base}/`;
  return `${normBase}${clean}`;
}
