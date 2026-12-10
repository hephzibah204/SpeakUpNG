/** In-memory fixed-window rate limiter (per instance). Best-effort abuse
 * brake for anonymous AI endpoints; not a billing meter. */
export interface RateLimiter { check(key: string, now?: number): boolean }
export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    check(key, now = Date.now()) {
      const e = hits.get(key);
      if (!e || now >= e.resetAt) { hits.set(key, { count: 1, resetAt: now + windowMs }); return true; }
      if (e.count >= limit) return false;
      e.count += 1; return true;
    },
  };
}
export function clientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  return (fwd?.split(',')[0]?.trim()) || request.headers.get('x-real-ip') || 'unknown';
}
/** Paths that require the admin session. Public AI chat stays open
 * (rate-limited in its route); every other /api/ai/* route is an
 * admin tool — several write AI-generated content to the database. */
export function isAdminGatedPath(pathname: string): boolean {
  if (pathname.startsWith('/admin') || pathname.startsWith('/api/admin/')) return true;
  if (pathname.startsWith('/api/ai/') && pathname !== '/api/ai/chat') return true;
  return false;
}
