import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attentionRows, byDeadline, compareMetrics, dateInput, exactRecords, inScope,
  normalizePhone, queueRecords, recordsInWindow, timeline, windowFor,
} from '../lib/operations.mjs';

const before = '2026-12-31T18:29:59.999Z';
const after = '2026-12-31T18:30:00Z';
const asOf = '2027-01-01T04:30:00Z';
const record = {
  id: 'order:order-1', kind: 'order', sourceId: 'order-1', kitchenId: 'kit-1',
  kitchen: 'Test Kitchen', city: 'Pune', at: after, references: ['txn-174'],
  paid: true, completed: true, amountPaise: 26300, revenuePaise: 155, earningsPaise: 24900,
};
const coverage = { orders: true, financials: true, disputes: true, payouts: true };
const today = windowFor(asOf, { period: 'today' });

test('uses IST midnight and inclusive dates, excluding undated records from date ranges only', () => {
  const prior = { at: before };
  const rows = [prior, record, {}];
  assert.equal(dateInput(after), '2027-01-01');
  assert.equal(dateInput(before), '2026-12-31');
  assert.deepEqual(recordsInWindow(rows, today), [record]);
  assert.deepEqual(recordsInWindow(rows, windowFor(asOf, { period: 'yesterday' })), [prior]);
  assert.deepEqual(recordsInWindow(rows, windowFor(asOf, { period: 'all' })), rows);
  assert.deepEqual(recordsInWindow(rows, windowFor(asOf, { period: 'custom', from: '2026-12-31', to: '2027-01-01' })), [prior, record]);
  for (const [from, to] of [['', ''], ['2027-01-01', '2026-12-31'], ['2027-01-01', '2027-01-02']]) {
    const invalid = windowFor(asOf, { period: 'custom', from, to });
    assert.ok(invalid.invalid);
    assert.deepEqual(compareMetrics(rows, coverage, invalid), []);
  }
});

test('metrics use completed orders for gross and net, paid day for counts and equivalent prior periods', () => {
  const refunded = { ...record, amountPaise: 10000, revenuePaise: 0, earningsPaise: 0, refundedPaise: 10000 };
  const previous = { ...record, at: before };
  const open = { ...record, completed: false };
  const unpaid = { ...record, paid: false };
  const result = compareMetrics([record, refunded, previous, open, unpaid, { ...record, kind: 'dispute' }], coverage, today);
  assert.deepEqual(result.map(item => item.previous), [1, 26300, 155, 24900]);
  assert.deepEqual(result.map(item => item.value), [3, 36300, 155, 24900]);
  assert.deepEqual(result[0].rows, [record, refunded, open]);
  for (const item of result.slice(1)) assert.deepEqual(item.rows, [record, refunded]);
  assert.equal(compareMetrics([previous], coverage, windowFor(asOf, { period: 'week' }))[0].previous, 0);
});

test('missing breakdown, zero, scoped-out and partial financials stay distinct', () => {
  const missing = { ...record, earningsPaise: undefined };
  assert.deepEqual(compareMetrics([record, missing], coverage, today).map(item => item.value), [2, 52600, 310, null]);
  assert.deepEqual(compareMetrics([], coverage, today).map(item => item.value), [0, 0, 0, 0]);
  assert.deepEqual(compareMetrics([record], {}, today), []);
  assert.equal(compareMetrics([record], { orders: true }, today).length, 1);
  assert.equal(compareMetrics([record], { ...coverage, partialFinancials: true }, today).length, 1);
  assert.equal(compareMetrics([record], coverage, null)[0].previous, undefined);
});

test('exact search covers scoped IDs, kitchens and transaction references without matching substrings', () => {
  for (const query of ['order-1', 'ORDER:ORDER-1', 'test kitchen ', 'kit-1', 'txn-174']) {
    assert.deepEqual(exactRecords([record], query), [record]);
  }
  for (const query of ['', 'order', 'txn-17', 'Test', 'Pune']) assert.deepEqual(exactRecords([record], query), []);
  assert.equal(normalizePhone('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhone('9876543210'), '+919876543210');
  for (const query of ['99999999', '1234567890', '+49 9876543210', '9876543210x']) assert.equal(normalizePhone(query), null);
});

test('task queues reconcile assignments, waiting states, due times, completion and intersected team and city filters', () => {
  const customer = { ...record, task: { dueAt: before, reason: 'Delayed order' }, work: { ownerId: 'me', team: 'Support', stage: 'CUSTOMER' } };
  const provider = { ...record, task: { dueAt: asOf, reason: 'Refund failed' }, work: { ownerId: 'someone', stage: 'PROVIDER' } };
  const pending = { ...record, kind: 'application', task: { reason: 'Pending application', stage: 'APPROVAL' } };
  const done = { ...customer, city: 'Hyderabad', work: { ...customer.work, stage: 'DONE' } };
  const rows = [record, pending, done, provider, customer];
  const queue = name => queueRecords(rows, name, 'me', asOf);
  assert.deepEqual(queue('all').sort(byDeadline), [customer, provider, pending]);
  assert.deepEqual(queue('unassigned'), [pending]);
  assert.deepEqual(queue('assigned'), [provider, customer]);
  assert.deepEqual(queue('mine'), [customer]);
  assert.deepEqual(queue('overdue'), [customer]);
  assert.deepEqual(queue('CUSTOMER'), [customer]);
  assert.deepEqual(queue('PROVIDER'), [provider]);
  assert.deepEqual(queue('APPROVAL'), [pending]);
  assert.deepEqual(queue('DONE'), [done]);
  assert.deepEqual(inScope(rows, { city: 'Pune', team: 'Support' }), [customer]);
});

test('attention cards expose only covered queues and preserve source identity for drill-downs', () => {
  const dispute = { ...record, kind: 'dispute', task: { reason: 'Refund pending' } };
  const mismatch = { ...record, kind: 'payout', task: { reason: 'Payout mismatch' } };
  const expired = { ...record, task: { reason: 'Payment expired' } };
  const declined = { ...record, paid: false, task: { reason: 'Payment failed' } };
  const cards = attentionRows([expired, mismatch, dispute, declined], coverage, 'me', asOf);
  const items = label => cards.find(item => item.label === label)?.rows;
  assert.deepEqual(items('Open disputes'), [dispute]);
  assert.deepEqual(items('Pending refunds'), [dispute]);
  assert.deepEqual(items('Payout mismatches'), [mismatch]);
  assert.deepEqual(items('Expired payments'), [expired]);
  assert.deepEqual(items('Failed payments'), [declined]);
  assert.equal(items('Pending applications'), undefined);
  assert.equal(attentionRows([], { orders: true }, 'me', asOf).some(item => /payments/.test(item.label)), false);
});

test('source events and task history share a newest-first timeline without modifying source records', () => {
  const earlier = { at: before, label: 'Paid' };
  const later = { at: after, label: 'Assigned' };
  const source = { events: [earlier], work: { history: [later] } };
  assert.deepEqual(timeline(source), [later, earlier]);
  assert.deepEqual(source.events, [earlier]);
});

test('support cards use authorized open cases, without duplicating them in task queues', () => {
  const support = { kind:'support', sourceId:'case-1', status:'OPEN', firstResponseDueAt:before };
  const answered = { ...support, firstRespondedAt:before };
  const rows = [support,answered,{...support,status:'CLOSED'},{...support,status:'RESOLVED'}];
  const cards = attentionRows(rows,{support:true},'me',asOf);
  assert.deepEqual(cards.find(row => row.label === 'Open support cases').rows,[support,answered]);
  assert.deepEqual(cards.find(row => row.label === 'Overdue first responses').rows,[support]);
  assert.deepEqual(exactRecords(rows,'case-1'),rows);
  assert.deepEqual(queueRecords(rows,'all','me',asOf),[]);
  assert.equal(attentionRows(rows,{},'me',asOf).some(row => /support/.test(row.label)),false);
});
