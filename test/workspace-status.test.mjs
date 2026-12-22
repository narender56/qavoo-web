import assert from 'node:assert/strict';
import {test} from 'node:test';
import {workspaceFetch} from '../lib/workspace-status.mjs';

test('workspace explains busy, rejected and uncertain responses without retrying writes',async t => {
  const fetch = t.mock.method(globalThis,'fetch',async () => new Response('<h1>Busy</h1>', {
    status:429,headers:{'retry-after':'90'},
  }));
  const result = await workspaceFetch('/partner/verify-phone',null);
  assert.deepEqual(result,{status:429,kind:'busy',retryAfter:'90',error:'The service is busy. Check again shortly.'});

  fetch.mock.mockImplementation(async () => new Response('Gateway busy',{status:503}));
  const unavailable = await workspaceFetch('/admin/api',{action:'REPORT'});
  assert.equal(unavailable.kind,'busy');
  assert.equal(fetch.mock.callCount(),2, 'The browser transport never retries a write on its own');

  fetch.mock.mockImplementation(async () => new Response(JSON.stringify({error:'Wrong code',code:'OTP_INVALID'}),{status:409}));
  const rejected = await workspaceFetch('/partner/verify-phone',{action:'VERIFY'});
  assert.equal(rejected.code,'OTP_INVALID');

  fetch.mock.mockImplementation(async () => Response.json({code:'HOSTED_VIEW_LIMIT'},{status:503}));
  const oversized = await workspaceFetch('/admin/api');
  assert.match(oversized.error,/too large/);

  fetch.mock.mockImplementation(async () => { throw Error('Connection closed'); });
  const uncertain = await workspaceFetch('/partner/verify-phone',{action:'VERIFY'});
  assert.match(uncertain.error,/confirmed outcome/);
});
