import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serviceOrigin } from '../lib/service-origin.mjs';
import { partnerApi } from '../lib/partner-api.mjs';

const env = { QAVOO_SITE_ORIGIN: 'https://staff.example.org', QAVOO_API_URL: 'https://api.example.org' };
test('partial and mixed configurations never send workspace credentials', () => {
  for (const url of [
    'http://127.0.0.1',
    'https://localhost',
    'https://127.0.0.1',
    'https://api.local',
    'https://user@example.com',
    'https://example.com?next=1',
    'https://example.com/prefix',
    'http://api.example.org',
  ]) {
    assert.equal(serviceOrigin({ ...env, QAVOO_API_URL: url }), null);
    assert.equal(serviceOrigin({ ...env, QAVOO_SITE_ORIGIN: url }), null);
  }
  assert.equal(serviceOrigin(env), env.QAVOO_API_URL);
  assert.equal(serviceOrigin({ QAVOO_API_URL: env.QAVOO_API_URL }), null);
  assert.equal(serviceOrigin({ QAVOO_API_URL: 'http://localhost:8787' }), 'http://localhost:8787');
});

test('hosted proxy sends scoped credentials only to the configured endpoint', async (t) => {
  const original = process.env;
  process.env = { ...original, ...env };
  t.after(() => {
    process.env = original;
  });
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push([url, init.headers.Authorization]);
    assert.equal(init.redirect, 'error');
    return Response.json({ ok: true });
  });
  for (const path of ['/admin/session', '/partner/applicant', '/published'])
    assert.ok((await partnerApi(path, undefined, 'fixture')).data.ok);
  assert.deepEqual(
    requests.map((r) => r[1]),
    ['Bearer fixture', 'Bearer fixture', undefined],
  );
  assert.ok(requests.every(([url]) => url.startsWith(env.QAVOO_API_URL + '/')));
});
