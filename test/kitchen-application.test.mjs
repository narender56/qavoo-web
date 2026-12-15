import assert from 'node:assert/strict';
import test from 'node:test';
import { changedDetails, draftValues } from '../lib/kitchen-application.mjs';

test('tab drafts exclude proof, consent, licence and submission secrets', () => {
  assert.deepEqual(draftValues({ name:'Cook', consent:'yes', code:'123456', fssai:'01234567890123',
    latitude:17, kitchen:'Demo', challengeToken:'x', submissionId:'hidden' }), { name:'Cook', kitchen:'Demo' });
});

test('applicant changes retain the selected pin when confirming a revised address', () => {
  const current = { latitude:17.25, longitude:78, address:'Old Street', name:'Chef', fssai:'12345678901234' };
  const form = new FormData();
  for (const [key, value] of Object.entries(current)) form.set(key, value);
  form.set('phone','fake');
  assert.deepEqual(changedDetails(current, form), { values:{} });
  form.set('address','New Street');
  form.set('fssai','');
  assert.deepEqual(changedDetails(current, form).values, { address:'New Street', fssai:'', latitude:17.25, longitude:78 });
  form.set('longitude','');
  assert.ok(changedDetails(current, form).error);
});

test('recovery retains a correction and refreshes untouched details, flagging conflicting edits', async () => {
  const { recoverApplicationDraft } = await import('../lib/kitchen-application.mjs');
  const before = { fields: { name:'A', kitchen:'First', address:'Old Street', latitude:17, longitude:78 } };
  const latest = { canCorrect:true, fields: { name:'B', kitchen:'Updated', address:'Other Street', latitude:16, longitude:78 } };
  const form = new FormData();
  for (const [key,value] of Object.entries(before.fields)) form.set(key,value);
  form.set('kitchen', 'Draft');
  form.set('address','New Street');
  const result = recoverApplicationDraft(before, latest, 'CORRECT', form);
  assert.deepEqual(result.fields, { name:'B', kitchen:'Draft', address:'New Street', latitude:'17', longitude:'78' });
  assert.deepEqual(result.conflicts.map(row => row.key), ['kitchen','address','latitude']);
  assert.equal(recoverApplicationDraft(before, latest, 'REAPPLY', form), null);
  form.set('reason', 'Please verify again.');
  assert.deepEqual(recoverApplicationDraft(before, {canAppeal:true}, 'APPEAL', form), { reason:'Please verify again.' });
});
