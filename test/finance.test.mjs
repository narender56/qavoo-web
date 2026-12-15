import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { canViewFinance, financeBody, financeMoney, financeRange, moveFinancePeriod, toPaise, validFinanceDay } from '../lib/finance.mjs';

test('finance scope permits global and explicit kitchens only', () => {
  const grant = (type,id,permission = 'finance.read') => ({ scope:{ type,id }, permissions:[permission] });
  assert.equal(canViewFinance([grant('GLOBAL')]),true);
  assert.equal(canViewFinance([grant('KITCHEN','one')]),true);
  assert.equal(canViewFinance([grant('KITCHEN')]),false);
  assert.equal(canViewFinance([grant('DEPARTMENT','one')]),false);
  assert.equal(canViewFinance([grant('GLOBAL', null, 'finance.export')]),false);
});

test('report requests keep only the period, exact date and kitchen selector', () => {
  assert.deepEqual(financeBody({ action:'EXPORT', period:'FY', date:'2026-03-31', kitchenId:'demo-1', ignored:true }),
    { action:'EXPORT', period:'FY', date:'2026-03-31', kitchenId:'demo-1' });
  assert.deepEqual(financeBody({ action:'REPORT', period:'MONTH' }),{ action:'REPORT', period:'MONTH' });
  for (const bad of [{ date:'2026-02-29' }, { date:'2026-03-31T12:00:00Z' }, { period:'toString' }, { kitchenId:'x?staff' }]) {
    assert.equal(financeBody({ action:'REPORT', period:'FY', ...bad }),null);
  }
});

test('expense writes carry idempotency reference and only supported expense fields', () => {
  const requestId = randomUUID();
  const expense = { action:'SUBMIT', requestId, category:'RENT', costCentre:'HQ', purpose:'Office rent',
    receipt:'INV/65-4.pdf', amount:113025, incurred:'2026-04-04' };
  assert.deepEqual(financeBody({ ...expense, status:'APPROVED' }),expense);
  assert.deepEqual(financeBody({ action:'REVERSE', requestId, id:'expense-1', reason:'Duplicate invoice' }),
    { action:'REVERSE', requestId, id:'expense-1', reason:'Duplicate invoice' });
  for (const bad of [{ requestId:'x' }, { amount:1.5 }, { receipt:'-missing-prefix' }]) {
    assert.equal(financeBody({ ...expense, ...bad }),null);
  }
  for (const action of ['PAYOUT','REFUND','SET_BANK','TRANSFER']) assert.equal(financeBody({ ...expense, action }),null);
});

test('matching preserves a signed paise amount and unrestricted original provider reference', () => {
  const input = { action:'RECONCILE',requestId:randomUUID(),id:'ledger:12',reference:'capture #12 – provider',
    bankReference:'BANK/2026-12',amount:-12505 };
  assert.deepEqual(financeBody({ ...input, account:'CAPTURE' }),input);
  assert.equal(financeBody({ ...input, amount:0 }),null);
  assert.equal(financeBody({ ...input, reference:'x'.repeat(161) }),null);
  assert.equal(financeBody({ ...input, bankReference:'/prefix' }),null);
});

test('period navigation and INR conversion avoid timezone and rounding shifts', () => {
  assert.equal(moveFinancePeriod('2026-03-01','MONTH',1),'2026-04-01');
  assert.equal(moveFinancePeriod('2026-04-01','FY',-1),'2025-04-01');
  assert.equal(moveFinancePeriod('2026-03-30','WEEK',1),'2026-04-06');
  assert.equal(moveFinancePeriod('2026-02-28','DAY',1),'2026-03-01');
  assert.match(financeRange({ period:'FY', start:'2026-04-01', end:'2027-03-31' }),/^FY 2026–27 .*IST$/);
  assert.equal(validFinanceDay('2028-02-29'),true);
  assert.equal(validFinanceDay('2028-02-31'),false);
  assert.equal(toPaise('249.05'),24905);
  assert.equal(toPaise('249.1'),24910);
  assert.equal(toPaise('249'),24900);
  assert.equal(toPaise('249.105'),null);
  assert.equal(toPaise('-1'),null);
  assert.equal(financeMoney(Number.MAX_SAFE_INTEGER),'₹9,00,71,99,25,47,409.91');
  assert.equal(financeMoney(-12505),'−₹125.05');
});
