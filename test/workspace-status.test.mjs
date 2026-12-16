import assert from 'node:assert/strict';
import {test} from 'node:test';
import {affected, pollDelay, pollWorkspace, retryAfterMs, workspaceFetch} from '../lib/workspace-status.mjs';

test('workspace keeps plain busy responses and defers background retries within the configured cadence',async t => {
  const fetch = t.mock.method(globalThis,'fetch',async () => new Response('<h1>Busy</h1>', {
    status:429,headers:{'retry-after':'90'},
  }));
  const result = await workspaceFetch('/rider/api',null);
  assert.deepEqual(result,{status:429,kind:'busy',retryAfter:'90',error:'The service is busy. Check again shortly.'});
  assert.equal(affected(result),true);
  assert.equal(pollDelay(5000,1,result,() => 0.5),91000);
  assert.equal(pollDelay(5000,30,{},() => 1),64000);
  assert.equal(pollDelay(5000,0,{},() => 0),5000);
  assert.equal(retryAfterMs('Thu, 01 Jan 1970 00:01:00 GMT',30000),30000);
  assert.equal(retryAfterMs('invalid'),undefined);

  fetch.mock.mockImplementation(async () => new Response('Gateway busy',{status:503}));
  const unavailable = await workspaceFetch('/admin/api',{action:'REPORT'});
  assert.equal(unavailable.kind,'busy');
  assert.equal(fetch.mock.callCount(),2, 'The browser transport never retries a write on its own');

  fetch.mock.mockImplementation(async () => new Response(JSON.stringify({error:'Wrong code',code:'HANDOFF_CODE_INVALID'}),{status:409}));
  const rejected = await workspaceFetch('/rider/api',{action:'DELIVER'});
  assert.equal(rejected.code,'HANDOFF_CODE_INVALID');
  assert.equal(affected(rejected),false);

  fetch.mock.mockImplementation(async () => Response.json({code:'HOSTED_VIEW_LIMIT'},{status:503}));
  const oversized = await workspaceFetch('/admin/api');
  assert.match(oversized.error,/too large/);
  assert.equal(affected(oversized),true);

  fetch.mock.mockImplementation(async () => { throw Error('Connection closed'); });
  const uncertain = await workspaceFetch('/rider/api',{action:'DELIVER'});
  assert.equal(affected(uncertain),true);
  assert.match(uncertain.error,/confirmed outcome/);
});

test('focus and reconnect coalesce while a read is in flight and respect its cooldown',async t => {
  const document = Object.assign(new EventTarget(),{hidden:false});
  const window = new EventTarget();
  globalThis.document = document;
  globalThis.window = window;
  t.mock.timers.enable({apis:['Date','setTimeout'],now:1000});
  t.mock.method(Math,'random',() => 0);
  let release;
  const read = t.mock.fn(() => new Promise(resolve => { release = resolve; }));
  const stop = pollWorkspace(read,5000);
  t.after(() => { stop(); delete globalThis.document; delete globalThis.window; });
  t.mock.timers.tick(5000);
  assert.equal(read.mock.callCount(),1);
  window.dispatchEvent(new Event('focus'));
  window.dispatchEvent(new Event('online'));
  t.mock.timers.tick(1000);
  assert.equal(read.mock.callCount(),1);
  release({error:'Busy',kind:'busy',retryAfter:'20'});
  await new Promise(resolve => setImmediate(resolve));
  window.dispatchEvent(new Event('online'));
  t.mock.timers.tick(19999);
  assert.equal(read.mock.callCount(),1);
  t.mock.timers.tick(1);
  assert.equal(read.mock.callCount(),2);
});
