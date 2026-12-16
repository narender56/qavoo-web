import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customerBody, supportBody, deadline, nextStates } from '../lib/service-desk.mjs';
import { contactBody } from '../lib/support-outbox.mjs';
import { openSubmissions } from '../lib/submissions.mjs';

test('customer decisions require a version, evidence, public message and internal reason', () => {
  const common = {version:0,customerId:'customer:test',message:'Customer visible text',reason:'Internal explanation',evidence:'Internal references'};
  for (const action of ['APPROVE_BAN','DECLINE_BAN','LIFT','UPHOLD','OVERTURN']) {
    const row = {...common, action, noticeId:'notice'};
    assert.deepEqual(customerBody({...row,verified:true,actorId:'staff'}),row);
    for (const key of Object.keys(row)) assert.equal(customerBody({...row,[key]:null}),null);
  }
  const timed = {...common, action:'ISSUE',kind:'TIMED'};
  for (const minutes of [0,null,undefined,1.2,43201]) assert.equal(customerBody({...timed,minutes}),null);
  for (const minutes of [1,43200]) assert.equal(customerBody({...timed,minutes}).minutes,minutes);
  assert.equal(customerBody({...timed,kind:'PROMO'}).kind,'PROMO');
  assert.equal(customerBody({action:'SEARCH',phone:'9876543210'}),null);
  assert.equal(customerBody({action:'DELETE',id:'case',version:0,reason:common.reason}),null);
});

test('support actions are separated from financial actions and require valid SLA limits', () => {
  const body = {action:'SET_SLA',version:2,minutes:{CRITICAL:1,ACTIVE_ORDER:30,FINANCE:90,GENERAL:10080}};
  assert.deepEqual(supportBody({...body,minutes:{...body.minutes,EXTRA:2}}),body);
  for(const minutes of [undefined,0,1.2,10081]) assert.equal(supportBody({...body,minutes:{...body.minutes,GENERAL:minutes}}),null);
  const change = {id:'case',version:0,action:'UPDATE'};
  for(const status of ['RESOLVED','INVENTED','OPEN']) assert.equal(supportBody({...change,status}),null);
  assert.deepEqual(supportBody({...change,priority:'FINANCE',refund:100}),{...change,priority:'FINANCE'});
  assert.deepEqual(nextStates('RESOLVED'),['OPEN','CLOSED']);
  assert.deepEqual(nextStates('CLOSED'),['OPEN']);
  assert.equal(nextStates('OPEN').includes('CLOSED'),false);
  const now = Date.parse('2026-03-05T00:00:00Z');
  const row = { firstResponseDueAt:new Date(now).toISOString() };
  assert.equal(deadline({},now),'No target');
  assert.equal(deadline(row,now+60000),'Overdue by 1m');
  assert.equal(deadline(row,now-3600000),'Due in 1h 0m');
  assert.equal(deadline({...row,firstRespondedAt:row.firstResponseDueAt},now),'Responded');
});

test('delivery review carries exact versions and a reason and drops attempts to mutate the order or payment', () => {
  const command = {id:'linked-case',version:3,dispatchVersion:4,action:'REVIEW_DISPATCH',decision:'APPROVE_RETURN',
    reason:'Reviewed the kitchen incident.'};
  assert.deepEqual(supportBody({...command,orderId:'forged',amountPaise:1000,deliveryStatus:'DELIVERED',code:'123456'}),command);
  assert.equal(supportBody({...command,decision:'RETRY'}).decision,'RETRY');
  for (const change of [{dispatchVersion:undefined},{version:-1},{dispatchVersion:1.5},{reason:'no'},{decision:'DELIVERED'},
    {decision:'REFUND'},{decision:'toString'},{id:'../order'}]) assert.equal(supportBody({...command,...change}),null);
});

test('outbox protects contact data across retries and excludes kitchen applications', () => {
  const store = openSubmissions(':memory:');
  try {
    const first = {submissionId:'contact',name:'Test',email:'qa@example.invalid',topic:'Privacy request',message:'Sample question'};
    store.add('/contact',first);
    store.add('/contact',{...first,name:'Changed'});
    store.add('/partner',{...first,submissionId:'application'});
    assert.equal(store.pendingCount(),1);
    assert.deepEqual(contactBody(store.pendingContacts()[0]),{requestId:'contact', name:first.name,email:first.email,topic:'PRIVACY',message:first.message});
    store.recordAttempt('contact','case-1');
    store.recordAttempt('contact',null);
    assert.equal(store.pendingCount(),0);
    assert.equal(store.receipt('/contact','contact').caseId,'case-1');
  } finally {store.close();}
});
