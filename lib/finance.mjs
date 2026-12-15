export const periods = { DAY: 'Day', WEEK: 'Week', MONTH: 'Month', FY: 'Financial year' };
const writeActions = ['SUBMIT', 'REVIEW', 'APPROVE', 'REJECT', 'REVERSE', 'PAY', 'RECONCILE'];
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_:@.+\/-]{1,160}$/.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const ref = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,79}$/.test(value);
const sourceRef = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
const trimmed = (value, min, max) => typeof value === 'string' && value.trim().length >= min && value.length <= max;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dateLabel = new Intl.DateTimeFormat('en-IN', { year:'numeric', month:'short', day:'numeric', timeZone:'UTC' });
const wholeRupees = new Intl.NumberFormat('en-IN');

export function validFinanceDay(value) {
  if (typeof value !== 'string' || !datePattern.test(value) || !Number.isFinite(Date.parse(value))) return false;
  return new Date(value).toISOString().slice(0, 10) === value;
}

export function financeBody(input) {
  const { action, period, date, kitchenId, requestId, id, category, costCentre, purpose, receipt, amount,
    incurred, reason, reference, bankReference } = input;
  if (action === 'REPORT' || action === 'EXPORT') {
    if (!Object.hasOwn(periods, period) || (date != null && !validFinanceDay(date)) ||
        (kitchenId != null && !identifier(kitchenId))) return null;
    return { action, period, ...(date && { date }), ...(kitchenId && { kitchenId }) };
  }
  if (!writeActions.includes(action) || !uuid(requestId)) return null;
  const body = { action, requestId };
  if (action === 'SUBMIT') {
    if (!trimmed(category, 1, 80) || !trimmed(costCentre, 2, 64) || !trimmed(purpose, 5, 240) ||
        !ref(receipt) || !Number.isSafeInteger(amount) || amount <= 0 || amount > 1_000_000_000_000 ||
        !validFinanceDay(incurred)) return null;
    return { ...body, category:category.trim(), costCentre:costCentre.trim(), purpose:purpose.trim(), receipt, amount, incurred };
  }
  if (!identifier(id)) return null;
  if (action === 'REJECT' || action === 'REVERSE') return trimmed(reason, 5, 240) ? { ...body, id, reason:reason.trim() } : null;
  if (action === 'PAY') return ref(reference) ? { ...body, id, reference } : null;
  if (action === 'RECONCILE') {
    if (!sourceRef(reference) || !ref(bankReference) || !Number.isSafeInteger(amount) || amount === 0) return null;
    return { ...body, id, reference, amount, bankReference };
  }
  return { ...body, id };
}

export function canViewFinance(grants) {
  return grants.some(grant => grant.permissions.includes('finance.read') &&
    (grant.scope.type === 'GLOBAL' || (grant.scope.type === 'KITCHEN' && !!grant.scope.id)));
}

export function moveFinancePeriod(start, period, direction) {
  if (!validFinanceDay(start)) return '';
  const date = new Date(start);
  if (period === 'DAY' || period === 'WEEK') {
    date.setUTCDate(date.getUTCDate() + direction * (period === 'DAY' ? 1 : 7));
  } else {
    date.setUTCMonth(date.getUTCMonth() + direction * (period === 'MONTH' ? 1 : 12));
  }
  return date.toISOString().slice(0, 10);
}

export function financeDay(value) {
  return validFinanceDay(value) ? dateLabel.format(new Date(value)) : 'Unavailable';
}

export function financeRange(report) {
  const range = report.start === report.end ? financeDay(report.start) :
    financeDay(report.start) + ' – ' + financeDay(report.end);
  if (report.period !== 'FY' || !validFinanceDay(report.start)) return range + ' · IST';
  const year = Number(report.start.slice(0, 4));
  return 'FY ' + year + '–' + String(year + 1).slice(-2) + ' · ' + range + ' · IST';
}

export function toPaise(value) {
  if (typeof value !== 'string' || !/^\d{1,13}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ''] = value.trim().split('.');
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}

export function financeMoney(paise) {
  if (!Number.isSafeInteger(paise)) return 'Unavailable';
  const amount = BigInt(Math.abs(paise));
  return (paise < 0 ? '−' : '') + '₹' + wholeRupees.format(amount / 100n) + '.' +
    String(amount % 100n).padStart(2, '0');
}
