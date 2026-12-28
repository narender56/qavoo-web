import test from 'node:test';
import assert from 'node:assert/strict';
import { joiningTerms, launchFacts, effectiveTerms, feeTerms, launchTerms } from '../lib/launch.mjs';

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
  const taxed = launchFacts({...source,platformFeeGstBasisPoints:1800});
  assert.match(feeTerms(taxed),/pays a ₹5 platform fee plus 18% GST once per order/);
  assert.match(feeTerms(data),/pays a ₹5 platform fee once per order/);
  const commission = launchFacts({...source,kitchenCommissionBasisPoints:725});
  assert.equal(commission.commission,'7.25%');
  assert.match(launchTerms(commission),/7\.25% commission from/);
  assert.match(launchTerms(launchFacts({...source,kitchenCommissionBasisPoints:500,commissionGstBasisPoints:1800})),/5% commission, plus 18% GST on the commission, from/);
  const joining = (normal, now) => launchFacts({...source,joiningFeePaise:normal,joiningFeeNowPaise:now});
  assert.equal(joiningTerms(joining(249900,0)),'Joining is free right now instead of ₹2,499.');
  assert.equal(joiningTerms(joining(249900,99900)),'The joining fee is ₹999 right now instead of ₹2,499.');
  assert.equal(joiningTerms(joining(249900,249900)),'The joining fee is ₹2,499.');
  assert.equal(joiningTerms(joining(0,0)),'Joining is free.');
  assert.equal(joining(249900,-1).joining,undefined);
  assert.match(joiningTerms(data),/confirm the joining fee/);
});
