import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { launchFacts, effectiveTerms } from '../lib/launch.mjs';
import { pricingBody, setupBody, inclusiveTax } from '../lib/commercial.mjs';

const requestId = randomUUID();
const reason = 'Reviewed local test agreement';
const effectiveAt = '2026-12-01T00:00:00.000Z';
const draft = {action:'DRAFT',requestId,reason,effectiveAt,assistedPaise:49900,restaurantPaise:149900,
  setupTaxBasisPoints:1800,baseVersion:'launch-v1',terms:'Terms for local test partners'};
const task = {action:'DELIVER_SETUP',id:'setup-1',kitchenId:'kitchen-1',version:0,requestId,reason};

test('Launch projection requires a genuinely free plan and limits public fields', () => {
  const launch = {id:'LAUNCH',setupPaise:0,monthlyPaise:0,taxPaise:0,totalPaise:0};
  const source = {termsVersion:'launch-v1',platformFeePaise:500,gstBasisPoints:500,terms:'private terms',
    offers:[{id:'ASSISTED'},launch],effectiveAt:new Date(0).toISOString()};
  const data = launchFacts(source);
  assert.deepEqual(data,{version:'launch-v1',effective:null,fee:'₹5',tax:'5%'});
  assert.doesNotMatch(effectiveTerms(data),/1970/);
  for (const key of ['monthlyPaise','totalPaise','taxPaise','setupPaise']) {
    assert.equal(launchFacts({...source,offers:[{...launch,[key]:1}]}),null);
  }
  assert.equal(launchFacts({...source,termsVersion:'<script>'}),null);
  assert.equal(launchFacts(null),null);
});

test('drafts cannot change food fees, free plan, audience, approver or previous versions', () => {
  assert.deepEqual(pricingBody({...draft,platformFeePaise:0,monthlyPaise:9,approvedBy:'forged',demo:true}),draft);
  for (const input of [{assistedPaise:0},{restaurantPaise:10000001},{setupTaxBasisPoints:10001},{setupTaxBasisPoints:-1},
    {assistedPaise:0.1},{terms:'  '},{reason:'short'},{baseVersion:null},{effectiveAt:'2026-01-02'},{action:'PUBLISH'}]) {
    assert.equal(pricingBody({...draft,...input}),null);
  }
  const action = {action:'APPROVE',catalogVersion:'version-2',reason,requestId};
  assert.deepEqual(pricingBody({...draft,...action}),action);
  assert.equal(inclusiveTax(49900,1800),7612);
  assert.equal(inclusiveTax(1,10000),1);
  assert.equal(inclusiveTax(10000000,0),0);
});

test('setup actions require a version, scoped reference and exact evidence for payment outcomes', () => {
  assert.deepEqual(setupBody({...task,approvedBy:'forged',amountPaise:2000}),task);
  for (const invalid of [{version:-1},{version:null},{requestId:'bad'},{kitchenId:'?all'},{action:'APPROVE'},{reason:''}]) {
    assert.equal(setupBody({...task,...invalid}),null);
  }
  const {reason:ignored,...base} = task;
  const confirmation = {...base,action:'CONFIRM_PAYMENT',reference:'case/01',amountPaise:49900,evidenceId:'SIM.01',occurredAt:effectiveAt};
  assert.deepEqual(setupBody(confirmation),confirmation);
  for (const invalid of [{reference:'bad ref'},{evidenceId:null},{amountPaise:-10},{occurredAt:'today'}]) {
    assert.equal(setupBody({...confirmation,...invalid}),null);
  }
  const renewal = {...confirmation,action:'RENEWAL_RESULT',reference:'demo.01',amountPaise:29900,result:'FAIL'};
  assert.deepEqual(setupBody(renewal),renewal);
  assert.equal(setupBody({...renewal,result:'PAID'}),null);
  assert.equal(setupBody({action:'DESK',kitchenId:'x?another=y'}),null);
});

test('hosted setup refunds pass exact positive amounts and provider references', () => {
  const request = {requestId, action:'START_REFUND', id:'work', kitchenId:'kitchen',version:2,reference:'refund-444', amountPaise:49900};
  assert.deepEqual(setupBody(request,true),request);
  assert.equal(setupBody({...request,reference:undefined},true),null);
  assert.equal(setupBody({...request,amountPaise:0},true),null);
});
