import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serviceOrigin, workspaceHost, workspaceRequest } from '../lib/service-origin.mjs';
import { partnerApi } from '../lib/partner-api.mjs';

const env = { QAVOO_SITE_ORIGIN: 'https://staff.example.org', QAVOO_API_URL: 'https://api.example.org' };
const request = (extra = {}, protocol = 'https:', method = 'POST') => ({
  method,
  nextUrl: { protocol },
  headers: new Headers({ host: 'staff.example.org', origin: env.QAVOO_SITE_ORIGIN, ...extra }),
});

test('hosted workspaces require an exact browser and configured upstream origin', () => {
  assert.equal(serviceOrigin(env), env.QAVOO_API_URL);
  assert.ok(workspaceRequest(request(), env));
  for (const extra of [
    { origin: 'null' },
    { host: 'staff.example.org.fake' },
    { 'x-forwarded-host': 'other.example.org' },
    { 'x-forwarded-proto': 'http' },
    { origin: 'https://other.example.org' },
    { host: 'localhost' },
  ])
    assert.equal(workspaceRequest(request(extra), env), false);
  assert.equal(workspaceRequest(request({}, 'http:'), env), false);
  const read = request({}, 'https:', 'GET');
  read.headers.delete('origin');
  assert.equal(workspaceRequest(read, env), true);
  read.method = 'POST';
  assert.equal(workspaceRequest(read, env), false);
  assert.ok(workspaceHost(new Headers({ host: 'localhost:4177' }), {}));
  assert.equal(workspaceHost(new Headers({ host: 'staff.example.org' }), {}), false);
});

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
  for (const path of ['/admin/session', '/partner/applicant', '/rider/jobs', '/published'])
    assert.ok((await partnerApi(path, undefined, 'fixture')).data.ok);
  assert.deepEqual(
    requests.map((r) => r[1]),
    ['Bearer fixture', 'Bearer fixture', 'Bearer fixture', undefined],
  );
  assert.ok(requests.every(([url]) => url.startsWith(env.QAVOO_API_URL + '/')));
});
