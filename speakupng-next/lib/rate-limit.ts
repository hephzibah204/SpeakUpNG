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
  // The platform sets x-real-ip and APPENDS the real client to
  // x-forwarded-for; the FIRST forwarded entry is client-supplied and
  // spoofable, so never key a limiter on it.
  const real = request.headers.get('x-real-ip')?.trim();
  if (real) return real;
  const fwd = request.headers.get('x-forwarded-for');
  const parts = fwd?.split(',').map((p) => p.trim()).filter(Boolean) ?? [];
  return parts[parts.length - 1] || 'unknown';
}
/** Paths that require the admin session. Public AI chat stays open
 * (rate-limited in its route); every other /api/ai/* route is an
 * admin tool — several write AI-generated content to the database. */
export function isAdminGatedPath(pathname: string): boolean {
  if (pathname.startsWith('/admin') || pathname.startsWith('/api/admin/')) return true;
  if (pathname.startsWith('/api/ai/') && pathname !== '/api/ai/chat') return true;
  return false;
}

/**
 * Genuinely public POST submissions: citizen input, votes, account and
 * DOSR self-service. Each handler still runs its own validation /
 * device brake / signed-in-account check — this list only exempts the
 * route from the ADMIN gate. POST only: the same path with PUT/PATCH/
 * DELETE is admin-gated, and any write route NOT listed here is
 * admin-gated by default (default-deny, Loop 18 P0: manifesto, blog,
 * coalition, political-event, project and verdict writes were
 * anonymous because the old gate listed only /admin, /api/admin and
 * /api/ai).
 */
const PUBLIC_POST_PATHS = new Set([
  '/api/admin/login',
  '/api/admin/logout',
  '/api/ai/chat',
  '/api/account/register',
  '/api/account/login',
  '/api/account/logout',
  '/api/account/phone',
  '/api/account/name',
  '/api/account/password',
  '/api/dashboard',
  '/api/dosr/balance',
  '/api/dosr/scorecard-shared',
  '/api/dosr/claims',
  '/api/dosr/claim',
  // Gated eco-claim-phone-proof branch (e7345ed) adds this public OTP
  // request route; allowlisted now so that merge cannot silently
  // admin-gate it. Harmless while the route does not exist here.
  '/api/dosr/claim/request-code',
  '/api/elections/2027',
  '/api/elections/2027/governorship',
  '/api/elections/2027/race',
  '/api/fact-checks',
  '/api/governance/petitions',
  '/api/incidents',
  '/api/polls/vote',
  '/api/projects/verify',
  '/api/promise',
  '/api/ratings',
  '/api/reports',
]);

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** True when this request needs the admin session cookie. */
export function requiresAdminAuth(pathname: string, method: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  // Admin UI, admin APIs and admin AI tools: every method.
  if (path === '/admin/login') return false;
  if (method.toUpperCase() === 'POST' && (path === '/api/admin/login' || path === '/api/admin/logout')) return false;
  if (method.toUpperCase() === 'GET' && path === '/api/admin/session') return false;
  if (isAdminGatedPath(path)) return true;
  // Reads stay public; writes are default-deny.
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;
  if (method.toUpperCase() === 'POST') {
    if (PUBLIC_POST_PATHS.has(path)) return false;
    // Community credibility vote on one fact-check (device-braked in
    // the handler). PUT/DELETE on the same path stay admin-gated.
    if (/^\/api\/fact-checks\/[^/]+$/.test(path)) return false;
  }
  return path.startsWith('/api/');
}
