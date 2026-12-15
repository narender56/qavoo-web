import { test } from 'node:test';
import assert from 'node:assert/strict';
import { financeCsv, printableFinance } from '../lib/finance-export.mjs';

const at = '2026-03-31T18:30:00.000Z';
const report = {
  can: { export: true },
  now: at,
  today: '2026-04-01',
  start: '2026-04-01',
  end: '2027-03-31',
  period: 'FY',
  scope: 'Test Kitchen',
  summary: {
    captured: 26600,
    completed: 26600,
    refunds: 0,
    gst: 1245,
    kitchen: 24855,
    revenue: 500,
    expenses: 12550,
    profit: -12050,
    cash: 26600,
    unallocated: 0,
  },
  balances: [{ account: 'KITCHEN_PAYABLE', opening: -100, movement: -24855, closing: -24955 }],
  entries: [
    {
      id: '4',
      kind: 'EXPENSE_APPROVED',
      source: 'EXPENSE:1',
      at,
      postedAt: at,
      lines: [
        { account: 'OPERATING_EXPENSES', debit: 12550, credit: 0 },
        { account: 'EXPENSES_PAYABLE', debit: 0, credit: 12550 },
      ],
    },
  ],
  matches: [{ id: '1', kind: 'CAPTURE', at, reference: 'ref-1', bankReference: 'bank-2', amount: 26600 }],
  expenses: [
    {
      id: '1',
      incurred: '2026-03-31',
      category: 'Office',
      costCentre: '  +3',
      receipt: 'R-2',
      purpose: '=HYPERLINK("test","<script>")',
      amount: 12550,
    },
    { id: '2', purpose: 'Never show this out of period expense' },
  ],
  issues: [],
};
test('print and CSV match financial totals, use IST and preserve signed decimal amounts', () => {
  for (const output of [financeCsv(report), printableFinance(report)]) {
    for (const text of [
      'FY 2026–27',
      '1 Apr 2026',
      '31 Mar 2027',
      'IST',
      'INR',
      'Test Kitchen',
      '266.00',
      '248.55',
      '12.45',
      '-120.50',
      '-249.55',
      'EXPENSE:1',
      'bank-2',
      'R-2',
    ])
      assert.ok(output.includes(text), text);
    assert.ok(!output.includes('Never show this'));
  }
  const csv = financeCsv(report);
  assert.ok(csv.includes('"\'  +3"'));
  assert.ok(csv.includes('"\'=HYPERLINK(""test""'));
  assert.ok(csv.includes('"-249.55"'));
  assert.ok(!printableFinance(report).includes('<script>'));
});
test('unknowns and scoped fields retain unavailable state, denied exports generate nothing', () => {
  for (const format of [financeCsv, printableFinance]) {
    assert.throws(() => format({ ...report, can: { export: false } }));
    const s = format({
      ...report,
      summary: { ...report.summary, expenses: null, profit: null },
      entries: [],
      expenses: null,
      incomplete: true,
      issues: [{ source: 'ORDER:4', reason: 'Unknown historical allocation' }],
    });
    assert.ok(
      !s.includes('Approved expenses') &&
        !s.includes('Profit / loss') &&
        s.includes('Incomplete records') &&
        s.includes('ORDER:4'),
    );
    assert.ok(!s.includes('R-2'));
    assert.ok(format({ ...report, summary: { ...report.summary, profit: null } }).includes('Unavailable'));
  }
});

test('fully refunded handoff is traceable as gross activity without adding journal lines', () => {
  const full = {
    ...report,
    refundedHandoffs: [{ orderId: 'refunded-pickup', at, amount: 26600 }],
  };
  for (const format of [financeCsv, printableFinance]) {
    const output = format(full);
    assert.ok(output.includes('refunded-pickup') && output.includes('included in gross activity only'));
  }
});

test('setup revenues and provider cash movements stay distinct in both authorised exports', () => {
  for (const format of [financeCsv,printableFinance]) {
    const output = format({...report,setup:{captured:49900,refunds:149900,revenue:-12345,tax:-4500}});
    for (const value of ['Setup payments captured','499.00','Setup refunds confirmed','1499.00',
      'Net setup revenue','-123.45','Net setup tax','-45.00','Net order fee revenue']) assert.ok(output.includes(value),value);
    assert.ok(!format(report).includes('Net setup revenue'));
  }
});
