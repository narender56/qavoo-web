const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,150}$/.test(value);
const proof = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{2,119}$/.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const validText = (value,min,max) => typeof value === 'string' && value.trim().length >= min && value.length <= max && !/[\x00-\x09\x0b-\x1f]/.test(value);
const amount = value => Number.isSafeInteger(value) && value > 0 && value <= 10000000;
const utc = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

export function inclusiveTax(paise, basisPoints) {
  const d = 10000 + basisPoints;
  return Math.floor((paise * basisPoints + d / 2) / d);
}

export function pricingBody(input) {
  const { action, requestId, assistedPaise, restaurantPaise, setupTaxBasisPoints, terms,
    reason, effectiveAt, catalogVersion, baseVersion } = input;
  if (action === 'DESK') return {action};
  if (!uuid(requestId) || !validText(reason,10,300)) return null;
  const body = {action,requestId,reason:reason.trim()};
  if (action === 'DRAFT' && id(baseVersion) && amount(assistedPaise) && amount(restaurantPaise) &&
    Number.isInteger(setupTaxBasisPoints) && setupTaxBasisPoints >= 0 && setupTaxBasisPoints <= 10000 &&
    validText(terms,3,1500) && utc(effectiveAt)) {
    return {...body,baseVersion,assistedPaise,restaurantPaise,setupTaxBasisPoints,terms:terms.trim(),effectiveAt};
  }
  return ['APPROVE','REJECT'].includes(action) && id(catalogVersion) ? {...body,catalogVersion} : null;
}

export const setupActions = {
  ASSIGN_SETUP:'Assign to me', DELIVER_SETUP:'Mark setup delivered',
  CONFIRM_PAYMENT:'Confirm payment', FAIL_PAYMENT:'Record failed payment', PAYMENT_UNKNOWN:'Mark payment uncertain',
  REVIEW_REFUND:'Review refund', REJECT_REFUND:'Reject refund', APPROVE_REFUND:'Approve refund', START_REFUND:'Start refund',
  CONFIRM_REFUND:'Confirm refund', FAIL_REFUND:'Record failed refund', REFUND_UNKNOWN:'Mark refund uncertain',
  RENEWAL_RESULT:'Record test result',
};
export const needsProof = action => ['RENEWAL_RESULT','CONFIRM_PAYMENT','FAIL_PAYMENT','CONFIRM_REFUND','FAIL_REFUND'].includes(action);
export const needsReason = action => !['ASSIGN_SETUP','START_REFUND','RENEWAL_RESULT','CONFIRM_PAYMENT','CONFIRM_REFUND'].includes(action);

export function setupBody(input, hosted = false) {
  const {action,requestId,kitchenId,id:workId,version,reason,reference,amountPaise,evidenceId,occurredAt,result} = input;
  if (action === 'DESK') return kitchenId === undefined || id(kitchenId) ? {action,kitchenId} : null;
  if (!uuid(requestId) || !id(kitchenId) || !id(workId) || !Number.isSafeInteger(version) || version < 0 ||
    !Object.hasOwn(setupActions,action)) return null;
  const body = {action,requestId,kitchenId,id:workId,version};
  if (needsReason(action)) {
    if (!validText(reason,10,300) || reason.includes('\n')) return null;
    body.reason = reason.trim();
  }
  if (hosted && action === 'START_REFUND')
    return proof(reference) && amount(amountPaise) ? {...body,reference,amountPaise} : null;
  if (needsProof(action)) {
    if (!proof(reference) || !amount(amountPaise)) return null;
    body.reference = reference;
    body.amountPaise = amountPaise;
    if (action === 'RENEWAL_RESULT') {
      if (!['SUCCESS','FAIL'].includes(result)) return null;
      body.result = result;
    }
    if (!proof(evidenceId) || !utc(occurredAt)) return null;
    body.evidenceId = evidenceId;
    body.occurredAt = occurredAt;
  }
  return body;
}
