const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const request = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const refundEvidence = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$/.test(value);
const payoutReference = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{2,119}$/.test(value);
const versioned = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const reasonValid = (reason,payout) => typeof reason === 'string' && reason.trim().length >= (payout ? 10 : 3)
  && reason.length <= (payout ? 300 : 500) && (!payout || !reason.includes('\n')) && !/[\x00-\x09\x0b-\x1f\x7f]/.test(reason);

export const outcomes = ['CONFIRM','RETURN','FAIL','ACKNOWLEDGE','UNKNOWN'];
export const requiresEvidence = (payout,action) => outcomes.includes(action) && !(payout && action === 'UNKNOWN');
export const needsReason = (payout,action) => action === 'VOID' || (payout && ['UNKNOWN','FAIL','RETURN','DESTINATION'].includes(action));

export function settlementBody(input, hosted = false) {
  const { action,resource:type,kitchenId,requestId,id,version,cycle,reason,kind,orderId,amountPaise,reference,
    occurredAt,evidenceId,method,masked } = input;
  if (action === 'DESK') return kitchenId === undefined ? {action} : identifier(kitchenId) ? {action,kitchenId} : null;
  if (!identifier(kitchenId) || !request(requestId) || !['PAYOUT','REFUND'].includes(type)) return null;
  const payout = type === 'PAYOUT';
  const base = {action,type,kitchenId,requestId};
  if (action === 'PREPARE') {
    if (payout) {
      const {expectedOrderCount,expectedTotalPaise,expectedDestinationVersion} = input;
      return typeof cycle === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(cycle)
        && [expectedOrderCount,expectedTotalPaise,expectedDestinationVersion].every(versioned)
        ? {...base,cycle,expectedOrderCount,expectedTotalPaise,expectedDestinationVersion} : null;
    }
    if (!['REFUND','CHARGEBACK'].includes(kind) || !identifier(orderId) || orderId.length > 120 || !positive(amountPaise)
        || !reasonValid(reason,false) || !refundEvidence(evidenceId)) return null;
    return {...base,kind,orderId,amountPaise,reason:reason.trim(),evidenceId};
  }
  if (!versioned(version)) return null;
  if (needsReason(payout,action)) {
    if (!reasonValid(reason,payout)) return null;
    base.reason = reason.trim();
  }
  if (action === 'DESTINATION') {
    if (!payout || typeof masked !== 'string') return null;
    const valid = method === (hosted ? 'BANK' : 'DEMO_BANK') ? /^(?:••••|\*{4}) \d{4}$/.test(masked) : hosted ? method === 'UPI' && /^\*{3}@[a-z0-9]{2,20}$/i.test(masked) : method === 'DEMO_UPI' && masked === '***@demo';
    return valid ? {...base,version,method,masked} : null;
  }
  if (!identifier(id)) return null;
  const record = {...base,id,version};
  if (hosted && payout && action === 'SUBMIT' && reference !== undefined)
    return payoutReference(reference) ? {...record,reference} : null;
  if (['APPROVE','VOID','SUBMIT'].includes(action) || (payout && action === 'UNKNOWN')) return record;
  if (!requiresEvidence(payout,action) || (payout ? action === 'ACKNOWLEDGE' : action === 'RETURN')) return null;
  if (!positive(amountPaise)) return null;
  if (payout) {
    if (!payoutReference(reference) || !payoutReference(evidenceId) || typeof occurredAt !== 'string' ||
      !Number.isFinite(Date.parse(occurredAt)) || new Date(occurredAt).toISOString() !== occurredAt) return null;
    record.occurredAt = occurredAt;
  } else if (!refundEvidence(reference) || !refundEvidence(evidenceId)) return null;
  return {...record,amountPaise,reference,evidenceId};
}

export function actionsFor(row, desk, payout) {
  const { can, actorId, preview } = desk;
  const { status,kind } = row;
  const actions = [];
  const chargeback = !payout && kind === 'CHARGEBACK';
  const valid = !payout || (!preview.payoutHold && preview.destination && row.destination?.revision === preview.destination.revision);
  if (status === 'DRAFT' && valid && can.approve && row.preparedBy !== actorId) actions.push('APPROVE');
  if (status === 'APPROVED' && valid) {
    if (chargeback && can.reconcile) actions.push('CONFIRM');
    if (!chargeback && can.submit) actions.push('SUBMIT');
  }
  if (can.void && (can.approve || row.preparedBy === actorId) && (status === 'DRAFT' || status === 'APPROVED' || (!payout && status === 'FAILED'))) actions.push('VOID');
  if (status === 'FAILED' && !payout && !chargeback && can.submit) actions.push('SUBMIT');
  if (can.reconcile) {
    if (payout && status === 'CONFIRMED') actions.push('RETURN');
    if (['SUBMITTED','UNKNOWN','ACKNOWLEDGED'].includes(status)) {
      if (!payout && status !== 'ACKNOWLEDGED' && !row.acknowledgedAt) actions.push('ACKNOWLEDGE');
      actions.push('CONFIRM');
      if (status !== 'UNKNOWN') actions.push('UNKNOWN');
      actions.push('FAIL');
    }
  }
  return actions;
}

export function payoutBlock(preview,schedule) {
  if (preview.payoutHold) return 'Payouts are on hold for this kitchen. Resolve the hold before preparing a transfer.';
  if (preview.heldAtCutoff) return 'This kitchen was on hold at cutoff. Eligible funds carry forward to the next monthly batch.';
  if (preview.activeBatchId) return 'An existing batch needs attention. Check payout history before preparing another.';
  if (schedule?.status === 'PREPARED') return 'This monthly cycle has already been prepared. Later eligible orders carry forward.';
  if (!preview.destination) return 'Verify a destination to prepare a payout.';
  if (!preview.orderCount && !preview.returnedCreditPaise) return 'No eligible orders or returned credits at this cutoff.';
  return '';
}
