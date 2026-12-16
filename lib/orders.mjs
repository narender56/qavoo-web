export const reportTopics = {
  ORDER:'Order issue', NO_SHOW:'Customer missed pickup', UNREACHABLE:'Customer unreachable',
  WRONG_ADDRESS:'Wrong delivery address', HANDOFF_FAILED:'Handoff failed',
  DISPUTED_COMPLETION:'Completion disputed', DELIVERY:'Delivery issue',
};

export function canViewOrders(grants, kitchenId) {
  function scopes(permission) {
    return grants.filter(g => g.permissions.includes(permission)).map(g => g.scope)
      .filter(s => s.type === 'GLOBAL' || (s.type === 'KITCHEN' && s.id && (!kitchenId || s.id === kitchenId)));
  }
  const access = scopes('orders.read');
  return scopes('operations.read').some(a => access.some(b =>
    a.type === 'GLOBAL' || b.type === 'GLOBAL' || a.id === b.id));
}

const complete = row => ['COLLECTED','DELIVERED'].includes(row.status);
const unfulfilled = row => ['RETURNED','NOT_COLLECTED'].includes(row.status);
const active = row => !complete(row) && !unfulfilled(row) && row.status !== 'CANCELLED' && row.paymentStatus === 'PAID';
export function allowedTopics(row) {
  if (!row.canReport) return [];
  if (complete(row)) return ['ORDER','DISPUTED_COMPLETION'];
  if (!active(row)) return ['ORDER'];
  return ['ORDER','UNREACHABLE','HANDOFF_FAILED', ...(row.fulfillment === 'DELIVERY' ? ['DELIVERY','WRONG_ADDRESS'] : ['NO_SHOW'])];
}

export function orderBody({ action, id, requestId, topic, message }) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_:@.+-]{1,160}$/.test(id)) return null;
  if (action === 'DETAIL') return { action,id };
  if (action !== 'REPORT' || typeof requestId !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId) ||
      typeof topic !== 'string' || !Object.hasOwn(reportTopics,topic) ||
      typeof message !== 'string' || message.trim().length < 10 || message.length > 1600) return null;
  return { action,id,requestId,topic,message:message.trim() };
}

export function queues(orders, query, kitchenId, method) {
  const match = query.trim().toLowerCase();
  const rows = orders.filter(row => (!kitchenId || row.kitchenId === kitchenId) && (!method || row.fulfillment === method) &&
    (!match || [row.id, row.kitchen, row.kitchenId, ...(row.references || [])].some(value => value?.toLowerCase() === match)));
  return {
    all:{label:'All orders',rows},
    alerts:{label:'Needs attention',rows:rows.filter(row => row.alerts.length)},
    active:{label:'In progress',rows:rows.filter(active)},
    checkout:{label:'Checkouts',rows:rows.filter(row => !complete(row) && !unfulfilled(row) && row.status !== 'CANCELLED' && !active(row))},
    completed:{label:'Completed',rows:rows.filter(complete)},
    unfulfilled:{label:'Unfulfilled',rows:rows.filter(unfulfilled)},
    cancelled:{label:'Cancelled',rows:rows.filter(row => row.status === 'CANCELLED')},
  };
}

export function nextDeadline(row, now) {
  const deadlines = [
    ['Refund', row.refundDueAt && row.refundStatus !== 'REFUNDED' && row.refundDueAt],
    ['Payment', row.paymentStatus === 'PENDING' && row.paymentUntil],
    ['Kitchen decision', row.status === 'REQUESTED' && row.decisionUntil],
    ['ETA', active(row) && row.etaAt],
  ].filter(([,at]) => typeof at === 'string' && Number.isFinite(Date.parse(at)));
  if (!deadlines.length) return '';
  const [label, stamp] = deadlines[0];
  const delta = Date.parse(stamp) - Date.parse(now);
  const minutes = Math.ceil(Math.abs(delta) / 60000);
  const duration = minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
  return label + (delta < 0 ? ' overdue by ' : ' in ') + duration;
}
