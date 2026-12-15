// Qavoo's operations calendar uses India time regardless of the staff device.
const dayMs = 86400000;
export const day = value => Math.floor((Date.parse(value) + 330 * 60000) / dayMs);
export const dateInput = value => new Date(day(value) * dayMs).toISOString().slice(0, 10);

export function windowFor(asOf, filters) {
  const today = day(asOf);
  switch (filters.period) {
    case 'today': return { start: today, end: today };
    case 'yesterday': return { start: today - 1, end: today - 1 };
    case 'week': return { start: today - 6, end: today };
    case 'month': return { start: today - 29, end: today };
    case 'custom': {
      const start = day(filters.from);
      const end = day(filters.to);
      return start <= end && end <= today ? { start, end } : { invalid: true };
    }
    default: return null;
  }
}

export function recordsInWindow(records, range) {
  if (!range) return records;
  if (range.invalid) return [];
  return records.filter(row => {
    const date = day(row.at);
    return date >= range.start && date <= range.end;
  });
}

export function inScope(records, { city, team }) {
  return records.filter(row => (!city || row.city === city) && (!team || row.work?.team === team));
}

export function exactRecords(records, text) {
  const query = text.trim().toLowerCase();
  if (!query) return [];
  return records.filter(row =>
    [row.sourceId, row.id, row.kitchen, row.kitchenId, ...(row.references ?? [])]
      .some(value => value && value.toLowerCase() === query));
}

export function normalizePhone(text) {
  const digits = text.replace(/[\s()-]/g, '');
  return /^(\+?91)?[6-9]\d{9}$/.test(digits) ? '+91' + digits.slice(-10) : null;
}

export const queues = {
  all: 'All open', mine: 'Mine', unassigned: 'Unassigned', assigned: 'Assigned', overdue: 'Overdue',
  CUSTOMER: 'Waiting on customer', PROVIDER: 'Waiting on provider', APPROVAL: 'Waiting for approval',
  DONE: 'Done',
};

export const stages = {
  OPEN: 'Open', CUSTOMER: queues.CUSTOMER, PROVIDER: queues.PROVIDER, APPROVAL: queues.APPROVAL, DONE: 'Done',
};

export const overdue = (row, asOf) => row.work?.stage !== 'DONE' && Date.parse(row.task?.dueAt) < Date.parse(asOf);

export function queueRecords(records, queue, employeeId, asOf) {
  return records.filter(row => {
    if (!row.task) return false;
    const stage = row.work?.stage ?? row.task.stage;
    if (queue === 'DONE') return stage === 'DONE';
    if (stage === 'DONE') return false;
    switch (queue) {
      case 'all': return true;
      case 'mine': return !!employeeId && row.work?.ownerId === employeeId;
      case 'unassigned': return !row.work?.ownerId;
      case 'assigned': return !!row.work?.ownerId;
      case 'overdue': return overdue(row, asOf);
      default: return stage === queue;
    }
  });
}

export function byDeadline(a, b) {
  const time = stamp => Number.isFinite(Date.parse(stamp)) ? Date.parse(stamp) : Infinity;
  return time(a.task?.dueAt) - time(b.task?.dueAt) || time(a.at) - time(b.at) || a.id.localeCompare(b.id);
}

// Keep the matching rows next to the value so the drill-down cannot diverge.
function metrics(records, coverage) {
  const paid = records.filter(row => row.kind === 'order' && row.paid);
  const completed = paid.filter(row => row.completed);
  const results = [];
  if (!coverage.orders) return results;
  results.push({ label: 'Paid orders', rows: paid, value: paid.length, count: true });
  function add(label, field) {
    const valid = completed.every(row => Number.isSafeInteger(row[field]));
    results.push({ label, rows: completed, value: valid ? completed.reduce((n, row) => n + row[field], 0) : null });
  }
  if (coverage.financials && !coverage.partialFinancials) {
    add('Completed order value', 'amountPaise');
    add('Qavoo revenue', 'revenuePaise');
    add('Kitchen earnings', 'earningsPaise');
  }
  return results;
}

export function compareMetrics(records, coverage, range) {
  if (range?.invalid) return [];
  const current = metrics(recordsInWindow(records, range), coverage);
  if (!range) return current;
  const previous = metrics(recordsInWindow(records, {
    start: range.start - (range.end - range.start + 1), end: range.start - 1,
  }), coverage);
  return current.map((item, index) => ({ ...item, previous: previous[index].value }));
}

export function attentionRows(records, coverage, employeeId, asOf) {
  const open = queueRecords(records, 'all', employeeId, asOf);
  const cards = [
    { label: 'Overdue', rows: queueRecords(open, 'overdue', employeeId, asOf) },
    { label: 'Unassigned', rows: queueRecords(open, 'unassigned', employeeId, asOf) },
  ];
  if (coverage.support) {
    const cases = records.filter(row => row.kind === 'support' && !['RESOLVED','CLOSED'].includes(row.status));
    cards.push({ label:'Open support cases', rows:cases },
      { label:'Overdue first responses', rows:cases.filter(row => !row.firstRespondedAt && Date.parse(row.firstResponseDueAt) < Date.parse(asOf)) });
  }
  for (const [source, label, reasons] of [
    ['orders', 'Delayed orders', ['Delayed order']],
    ['financials', 'Failed payments', ['Payment failed']],
    ['financials', 'Expired payments', ['Payment expired']],
    ['financials', 'Failed refunds', ['Refund failed']],
    ['financials', 'Pending refunds', ['Refund pending']],
    ['applications', 'Pending applications', ['Pending application']],
    ['locations', 'Location changes', ['Location change']],
    ['disputes', 'Open disputes', ['Dispute']],
    ['payouts', 'Payout mismatches', ['Payout mismatch']],
    ['payouts', 'Failed payouts', ['Payout failed']],
  ]) {
    if (!coverage[source]) continue;
    const rows = open.filter(row => source === 'disputes' ? row.kind === 'dispute' : reasons.includes(row.task.reason));
    cards.push({ label, rows });
  }
  return cards;
}

export function timeline(row) {
  return [...(row.events || []), ...(row.work?.history || [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
