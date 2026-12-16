import { dispatchDecisions } from './admin-dispatch.mjs';

export const priorities = {
  CRITICAL: 'Critical', ACTIVE_ORDER: 'Active order', FINANCE: 'Finance', GENERAL: 'General',
};
export const caseStates = {
  OPEN: 'Open', INVESTIGATING: 'Investigating', WAITING_CUSTOMER: 'Waiting for customer',
  WAITING_PROVIDER: 'Waiting for provider', ESCALATED: 'Escalated', RESOLVED: 'Resolved', CLOSED: 'Closed',
};
export const kinds = {
  WARNING: 'Warning', PROMO: 'Promotion restriction', TIMED: 'Timed restriction', SUSPEND: 'Suspension', BAN: 'Permanent ban',
};

export function nextStates(status) {
  if (status === 'RESOLVED') return ['OPEN', 'CLOSED'];
  if (status === 'CLOSED') return ['OPEN'];
  return Object.keys(caseStates).filter(key => key !== 'CLOSED' && key !== status);
}

export function deadline(row, now) {
  if (row.firstRespondedAt) return 'Responded';
  const ms = Date.parse(row.firstResponseDueAt) - now;
  if (!Number.isFinite(ms)) return 'No target';
  const minutes = Math.ceil(Math.abs(ms) / 60000);
  const duration = minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
  return ms < 0 ? 'Overdue by ' + duration : 'Due in ' + duration;
}

const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_:@.+-]{1,160}$/.test(id);
const validVersion = value => Number.isSafeInteger(value) && value >= 0;
const validText = (text, min, max) => typeof text === 'string' && text.trim().length >= min && text.length <= max;

export function customerBody(input) {
  const { action, version, id, phone, customerId, noticeId, kind, minutes, message, reason, evidence } = input;
  if (action === 'SEARCH') return typeof phone === 'string' && /^\+91[6-9]\d{9}$/.test(phone) ? { action, phone } : null;
  if (!validVersion(version) || !validText(reason, 10, 300)) return null;
  if (action === 'REVIEW_CLOSURE') return validId(id) ? { action, version, id, reason } : null;
  if (!validId(customerId) || !validText(message, 10, 500) || !validText(evidence, 10, 1000)) return null;
  const body = { action, version, customerId, message, reason, evidence };
  if (action === 'ISSUE' && Object.hasOwn(kinds, kind)) {
    if (kind === 'TIMED' || (kind === 'PROMO' && minutes != null)) {
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 43200) return null;
      body.minutes = minutes;
    }
    return { ...body, kind };
  }
  if (['APPROVE_BAN','DECLINE_BAN','LIFT','UPHOLD','OVERTURN'].includes(action) && validId(noticeId)) {
    return { ...body, noticeId };
  }
  return null;
}

export function supportBody(input) {
  const { action, version, id, ownerId, minutes, message, status, priority } = input;
  if (!validVersion(version)) return null;
  if (action === 'SET_SLA') {
    const keys = Object.keys(priorities);
    if (!keys.every(key => Number.isInteger(minutes?.[key]) && minutes[key] >= 1 && minutes[key] <= 10080)) return null;
    return { action, version, minutes: Object.fromEntries(keys.map(key => [key, minutes[key]])) };
  }
  if (!validId(id)) return null;
  const body = { action, version, id };
  if (action === 'REVIEW_DISPATCH') {
    const { dispatchVersion, decision, reason } = input;
    if (!validVersion(dispatchVersion) || typeof decision !== 'string' || !Object.hasOwn(dispatchDecisions,decision) ||
        !validText(reason, 10, 300)) return null;
    return { ...body, dispatchVersion, decision, reason:reason.trim() };
  }
  if (action === 'ASSIGN') return ownerId === null || validId(ownerId) ? { ...body, ownerId } : null;
  if (action === 'REPLY' || action === 'NOTE') return validText(message, 1, 1600) ? { ...body, message } : null;
  if (action !== 'UPDATE' || (!status && !priority)) return null;
  if ((message != null || status === 'RESOLVED' || status === 'OPEN') && !validText(message, 1, 1600)) return null;
  if ((status && !Object.hasOwn(caseStates, status)) || (priority && !Object.hasOwn(priorities, priority))) return null;
  return { ...body, ...(message && { message }), ...(status && { status }), ...(priority && { priority }) };
}
