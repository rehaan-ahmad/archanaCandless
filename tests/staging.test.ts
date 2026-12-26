import assert from 'node:assert/strict';
import test from 'node:test';
import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import plan from '../scripts/staging.example.json';
import { routes } from '@candles/contracts';
test('T25 staging plan excludes live services and cannot start local adapters', () => {
  assert.equal(plan.release, 'blocked');
  assert.equal(plan.plan, 'free');
  assert.equal(plan.newOrdersPaused, true);
  assert.equal(plan.paymentMode, 'test');
  assert.equal(plan.paymentProvider, 'Razorpay');
  const defaults = parseEnv(readFileSync('contracts/config.example.env', 'utf8'));
  for (const [key, value] of Object.entries(plan.variables)) {
    assert.ok(Object.hasOwn(defaults, key));
    if (key.endsWith('_ORIGIN')) assert.match(value, /^https:\/\/[a-z]+\.staging\.invalid$/);
    else if (key === 'ENVIRONMENT') assert.equal(value, 'staging');
    else if (key === 'SHIPPING_MODE') assert.equal(value, 'two_stage');
    else assert.equal(value, 'false');
  }
  assert.notEqual(plan.variables.STORE_ORIGIN, plan.variables.OWNER_ORIGIN);
  assert.equal(plan.worker.databaseBinding, 'DB');
  assert.equal(plan.worker.databaseId, null);
  assert.equal(routes.find((r) => r.id === 'providerEvent')?.path, plan.worker.webhook);
  for (const [audience, site] of Object.entries(plan.pages)) {
    assert.equal(site.audience, audience);
    assert.equal(site.directory, 'apps/' + audience + '/dist');
    assert.equal(site.route, '/api/*');
  }
  const attempt = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/build.ts'], {
    env: { ...process.env, ...plan.variables },
  });
  assert.notEqual(attempt.status, 0);
  assert.match(attempt.stderr.toString(), /Local mode required/);
});
