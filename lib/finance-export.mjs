import { financeRange } from './finance.mjs';

const metrics = {
  captured: 'Order payments captured',
  completed: 'Completed order value',
  refunds: 'Order refunds confirmed',
  gst: 'Net GST allocation',
  kitchen: 'Net kitchen earnings',
  revenue: 'Net order fee revenue',
  expenses: 'Approved expenses',
  profit: 'Profit / loss',
  cash: 'Matched cash movement',
  unallocated: 'Unallocated movement',
};
const label = (key) => key.replaceAll('_', ' ').toLowerCase();
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'medium' });
const when = (value) => (value ? clock.format(new Date(value)) : 'Unavailable');
function amount(value) {
  if (value == null) return 'Unavailable';
  const paise = BigInt(value);
  const positive = paise < 0n ? -paise : paise;
  return (paise < 0n ? '-' : '') + positive / 100n + '.' + String(positive % 100n).padStart(2, '0');
}

// Use the authorised export response, with one definition for the two output formats.
function sections(report) {
  if (!report.can.export) throw new Error('You need permission to export this report.');
  const rows = [
    [
      'Financial summary',
      ['Measure', 'INR'],
      Object.entries(metrics)
        .filter(([key]) => report.expenses != null || !['expenses', 'profit'].includes(key))
        .map(([key, title]) => [title, amount(report.summary[key])]),
    ],
    [
      'Account balances · debit positive, credit negative',
      ['Account', 'Opening', 'Movement', 'Closing'],
      report.balances.map((b) => [label(b.account), amount(b.opening), amount(b.movement), amount(b.closing)]),
    ],
    [
      'Journal',
      ['ID', 'Event / posted (IST)', 'Source / reference', 'Kitchen', 'Account', 'Debit', 'Credit'],
      report.entries.flatMap((e) =>
        e.lines.map((l) => [
          e.id,
          [when(e.at), when(e.postedAt)].join(' / '),
          [e.source, e.reference, e.related].filter(Boolean).join(' / '),
          e.kitchenId || 'Company',
          label(e.kind) + ' · ' + label(l.account),
          amount(l.debit),
          amount(l.credit),
        ]),
      ),
    ],
    [
      'Simulated bank matches',
      ['Entry', 'Matched (IST)', 'Kind', 'Source reference', 'Bank reference', 'Signed INR'],
      report.matches.map((m) => [m.id, when(m.at), label(m.kind), m.reference, m.bankReference, amount(m.amount)]),
    ],
  ];
  if (report.setup) rows.splice(1,0,[
    'Setup services · revenue recognised on delivery',
    ['Measure','INR'],
    [['Setup payments captured',amount(report.setup.captured)],['Setup refunds confirmed',amount(report.setup.refunds)],
     ['Net setup revenue',amount(report.setup.revenue)],['Net setup tax',amount(report.setup.tax)]],
  ]);
  if (report.refundedHandoffs?.length)
    rows.push([
      'Orders fully refunded before handoff · included in gross activity only',
      ['Order', 'Handoff (IST)', 'Gross INR'],
      report.refundedHandoffs.map((row) => [row.orderId, when(row.at), amount(row.amount)]),
    ]);
  const byId = new Map((report.expenses ?? []).map((x) => ['EXPENSE:' + x.id, x]));
  const costs = report.entries
    .filter((e) => byId.has(e.source))
    .map((e) => {
      const x = byId.get(e.source);
      return [e.id, label(e.kind), x.incurred, x.category, x.costCentre, x.receipt, x.purpose, amount(x.amount)];
    });
  if (costs.length)
    rows.push([
      'Expense details · see journal for direction',
      ['Entry', 'Event', 'Incurred', 'Category', 'Cost centre', 'Receipt', 'Purpose', 'Face value'],
      costs,
    ]);
  if (report.issues.length)
    rows.push(['Open data issues · all dates', ['Source', 'Issue'], report.issues.map((i) => [i.source, i.reason])]);
  return rows;
}
function heading(report) {
  return [
    'Qavoo · Local simulation · INR',
    report.scope,
    financeRange(report),
    'Generated ' + when(report.now) + ' IST',
    'Event dates · revenue at completion · expenses at approval · cash at matching',
    ...(report.setup && report.expenses != null ? ['Operating result = order fees + net setup revenue − approved expenses'] : []),
    ...(report.incomplete
      ? [report.expenses == null ? 'Incomplete records · review allocations' : 'Incomplete records · profit withheld']
      : []),
  ];
}
function csvCell(value) {
  const raw = String(value ?? '');
  // Quoting alone does not prevent spreadsheet commands. Negative amounts remain numeric.
  const safe = /^[\s\u200B-\u200F\uFEFF]*[=+@\-＝＋＠－]/u.test(raw) && !/^-\d+\.\d{2}$/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function financeCsv(report) {
  const blocks = sections(report);
  const rows = [
    ...heading(report).map((s) => [s]),
    ...blocks.flatMap(([section, columns, lines]) => [[], [section], columns, ...lines]),
  ];
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
const escape = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
export function printableFinance(report) {
  const tables = sections(report)
    .map(
      ([title, columns, rows]) =>
        '<h2>' +
        escape(title) +
        '</h2><table><thead><tr>' +
        columns.map((c) => '<th>' + escape(c) + '</th>').join('') +
        '</tr></thead><tbody>' +
        rows.map((row) => '<tr>' + row.map((c) => '<td>' + escape(c) + '</td>').join('') + '</tr>').join('') +
        '</tbody></table>',
    )
    .join('');
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Qavoo finance ' +
    escape(report.start) +
    '</title>' +
    '<style>@page{size:A4 landscape;margin:12mm}body{color:#16293b;font:10pt system-ui}header{line-height:1.55;border-left:4px solid #D42643;padding-left:12px}h2{font-size:13pt;break-after:avoid;margin:20px 0 6px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8pt}td,th{padding:5px;text-align:left;border-bottom:1px solid #d5dce2;overflow-wrap:anywhere;vertical-align:top}tr{break-inside:avoid}th{color:#316381}</style>' +
    '<header>' +
    heading(report).map(escape).join('<br>') +
    '</header>' +
    tables +
    '</html>'
  );
}
export function downloadFinance(report, format) {
  if (format === 'CSV') {
    const link = document.createElement('a');
    link.download = 'qavoo-finance-' + report.start + '-' + report.end + '.csv';
    link.href = URL.createObjectURL(new Blob([financeCsv(report)], { type: 'text/csv;charset=utf-8' }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return;
  }
  if (format !== 'PDF') throw new Error('Choose CSV or PDF.');
  const frame = document.createElement('iframe');
  frame.title = 'Print finance report or save as PDF';
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.srcdoc = printableFinance(report);
  frame.onload = () => {
    const cleanup = () => frame.remove();
    frame.contentWindow.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(cleanup, 120000);
    frame.contentWindow.print();
  };
  document.body.append(frame);
}
