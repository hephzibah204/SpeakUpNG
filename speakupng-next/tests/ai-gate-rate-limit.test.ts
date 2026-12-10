import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter, isAdminGatedPath } from '../lib/rate-limit';
test('admin AI tools are gated, public chat is not', () => {
  for (const p of ['/api/ai/enrich-all','/api/ai/generate-profile','/api/ai/repair-official','/api/ai/verify-promise','/api/ai/official-sentiment','/api/ai/mandate-context','/admin','/api/admin/polls'])
    assert.equal(isAdminGatedPath(p), true, p);
  for (const p of ['/api/ai/chat','/polls','/api/polls/vote','/dashboard'])
    assert.equal(isAdminGatedPath(p), false, p);
});
test('rate limiter allows up to limit then blocks until window resets', () => {
  const rl = createRateLimiter(3, 1000);
  assert.equal(rl.check('a', 0), true); assert.equal(rl.check('a', 1), true);
  assert.equal(rl.check('a', 2), true); assert.equal(rl.check('a', 3), false);
  assert.equal(rl.check('b', 3), true);
  assert.equal(rl.check('a', 1001), true);
});
import { canonicalPresidentialTicket } from '../lib/election-vote-validation';
test('presidential vote validation rejects invented candidates', () => {
  assert.equal(canonicalPresidentialTicket('Fake Person', 'APC'), null);
  assert.equal(canonicalPresidentialTicket('Bola Ahmed Tinubu', 'LP'), null);
  assert.deepEqual(canonicalPresidentialTicket('bola ahmed tinubu', 'APC'),
    { candidateName: 'Bola Ahmed Tinubu', party: 'All Progressives Congress' });
});
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
test('AI routes never return raw error.message to clients (provider/internals leak)', () => {
  const base = join(process.cwd(), 'app/api/ai');
  for (const dir of readdirSync(base)) {
    const src = readFileSync(join(base, dir, 'route.ts'), 'utf8');
    assert.ok(!/NextResponse\.json\(\{ error: error\.message/.test(src), dir);
  }
});
