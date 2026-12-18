import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactBody } from '../lib/support-outbox.mjs';
import { openSubmissions } from '../lib/submissions.mjs';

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
