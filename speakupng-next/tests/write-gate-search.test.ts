import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { clientIp, requiresAdminAuth } from '../lib/rate-limit';
import { escapeLike, likePattern, search2027Candidates } from '../lib/search-helpers';
import { INEC_2027_PRESIDENTIAL } from '../lib/inec-2027-presidential';

// Loop 18 P0 regression: every write route that was anonymous live
// (Loop 17 adv14) must now require the admin session -> middleware 401.
const PREVIOUSLY_OPEN: Array<[string, string]> = [
  ['POST', '/api/manifestos'],
  ['DELETE', '/api/manifestos'],
  ['DELETE', '/api/manifestos/some-id'],
  ['PUT', '/api/fact-checks/some-id'],
  ['DELETE', '/api/fact-checks/some-id'],
  ['PUT', '/api/incidents/some-id'],
  ['DELETE', '/api/incidents/some-id'],
  ['POST', '/api/coalitions'],
  ['PUT', '/api/coalitions/some-id'],
  ['DELETE', '/api/coalitions/some-id'],
  ['POST', '/api/political-events'],
  ['PUT', '/api/political-events/some-id'],
  ['DELETE', '/api/political-events/some-id'],
  ['POST', '/api/projects'],
  ['POST', '/api/blog/posts'],
  ['PUT', '/api/blog/posts/some-id'],
  ['PATCH', '/api/blog/posts/some-id'],
  ['DELETE', '/api/blog/posts/some-id'],
  // Default-deny: a write route nobody has classified yet is gated.
  ['POST', '/api/some-future-route'],
  ['DELETE', '/api/some-future-route/some-id'],
  ['POST', '/api/ai/enrich-all'],
  ['POST', '/api/admin/polls'],
  ['GET', '/api/admin/polls'],
  ['GET', '/admin'],
];

test('previously anonymous content writes now require admin auth', () => {
  for (const [method, path] of PREVIOUSLY_OPEN) {
    assert.equal(requiresAdminAuth(path, method), true, `${method} ${path}`);
  }
});

const PUBLIC_POSTS = [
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
  '/api/dosr/claim/request-code', // gated eco-claim branch route
  '/api/elections/2027',
  '/api/elections/2027/governorship',
  '/api/elections/2027/race',
  '/api/fact-checks',
  '/api/fact-checks/some-id', // community credibility vote
  '/api/governance/petitions',
  '/api/incidents',
  '/api/polls/vote',
  '/api/projects/verify',
  '/api/promise',
  '/api/ratings',
  '/api/reports',
];

test('genuine public submissions stay POST-only, reads stay public', () => {
  for (const path of PUBLIC_POSTS) {
    assert.equal(requiresAdminAuth(path, 'POST'), false, `POST ${path}`);
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      assert.equal(requiresAdminAuth(path, method), true, `${method} ${path}`);
    }
  }
  for (const path of ['/api/manifestos', '/api/blog/posts', '/api/search', '/api/officials', '/api/coalitions']) {
    assert.equal(requiresAdminAuth(path, 'GET'), false, `GET ${path}`);
  }
  assert.equal(requiresAdminAuth('/admin/login', 'GET'), false);
  assert.equal(requiresAdminAuth('/api/admin/session', 'GET'), false);
});

test('every API write handler in the tree is gated or on the public list', () => {
  const base = join(process.cwd(), 'app/api');
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? walk(p) : name === 'route.ts' ? [p] : [];
    });
  for (const file of walk(base)) {
    const routePath = '/api' + file.slice(base.length).replace(/\/route\.ts$/, '');
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/export\s+(?:async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b/g)) {
      const method = m[1];
      const concrete = routePath.replace(/\[[^\]]+\]/g, 'some-id');
      if (!requiresAdminAuth(concrete, method)) {
        assert.ok(
          method === 'POST' && PUBLIC_POSTS.includes(concrete),
          `${method} ${routePath} is neither admin-gated nor a known public submission`
        );
      }
    }
  }
});

test('middleware actually runs the gate on all API paths', () => {
  const src = readFileSync(join(process.cwd(), 'middleware.ts'), 'utf8');
  assert.match(src, /requiresAdminAuth\(pathname, request\.method\)/);
  assert.match(src, /matcher: \['\/admin\/:path\*', '\/api\/:path\*'\]/);
  assert.match(src, /status: 401/);
});

test('no API route returns raw error.message to clients', () => {
  const base = join(process.cwd(), 'app/api');
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? walk(p) : name === 'route.ts' ? [p] : [];
    });
  for (const file of walk(base)) {
    const src = readFileSync(file, 'utf8');
    assert.ok(!/error:\s*(error|err)\.message/.test(src), file);
    assert.ok(!/details:\s*(error|err)\.message/.test(src), file);
    assert.ok(!/reason:\s*e\.message/.test(src), file);
  }
});

test('search LIKE pattern escapes wildcards', () => {
  assert.equal(escapeLike('100%_x\\y'), '100\\%\\_x\\\\y');
  assert.equal(likePattern('Tinubu'), '%tinubu%');
  assert.equal(likePattern('%'), '%\\%%');
});

test('search covers 2027 candidates with profile-stable ids', () => {
  const hits = search2027Candidates('Tinubu');
  const idx = INEC_2027_PRESIDENTIAL.findIndex((t) => t.candidate_name === 'Bola Ahmed Tinubu');
  assert.ok(idx >= 0);
  assert.ok(
    hits.some((h) => h.id === `inec-2027-presidential-${idx}` && h.name === 'Bola Ahmed Tinubu'),
    JSON.stringify(hits)
  );
  // Wildcards are literal text here, never match-everything.
  assert.deepEqual(search2027Candidates('%'), []);
  assert.deepEqual(search2027Candidates('_'), []);
  assert.deepEqual(search2027Candidates('   '), []);
});

test('search route: integer is_active, escaped LIKE, honest errors', () => {
  const src = readFileSync(join(process.cwd(), 'app/api/search/route.ts'), 'utf8');
  assert.ok(!src.includes('[true,'), 'boolean is_active param broke search live');
  assert.match(src, /\[1, searchTerm, searchTerm\]/);
  assert.match(src, /ESCAPE/);
  assert.ok(!/catch \{\s*return NextResponse\.json\(\{ results: \[\] \}\)/.test(src));
  assert.match(src, /status: 500/);
});

test('clientIp cannot be spoofed via the first x-forwarded-for entry', () => {
  const req = (headers: Record<string, string>) =>
    new Request('https://example.test/', { headers });
  assert.equal(clientIp(req({ 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '1.2.3.4, 203.0.113.9' })), '203.0.113.9');
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.2.3.4, 198.51.100.7' })), '198.51.100.7');
  assert.equal(clientIp(req({})), 'unknown');
});
