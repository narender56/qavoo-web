export const publishingKinds = { RULE:'Settings', CONTENT:'Website content', COUPON:'Coupons', MESSAGE:'Messages' };
const actions = new Set(['APPROVE', 'REJECT', 'WITHDRAW']);
const code = /^[A-Z0-9]{3,24}$/;
const identifier = /^[a-z0-9_./:-]{1,160}$/i;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const audiences = new Set(['customer', 'partner']);
const destinations = new Set(['HOME', 'SUPPORT', 'ORDERS']);
const validId = value => typeof value === 'string' && identifier.test(value);
const string = (value,min,max) => typeof value === 'string' && value.trim().length >= min && value.length <= max;
const positiveInt = value => Number.isSafeInteger(value) && value > 0;
const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

export function canPublishView(grants) {
  return grants.some(grant => grant.scope.type === 'GLOBAL' && grant.permissions.includes('publishing.read'));
}

function coupon(value) {
  const { discountPaise,maxUses,maxUsesPerCustomer,budgetPaise,fulfillment } = value ?? {};
  if (!positiveInt(discountPaise) || discountPaise % 100 !== 0 ||
      !positiveInt(maxUses) || !positiveInt(maxUsesPerCustomer) || maxUsesPerCustomer > maxUses ||
      !positiveInt(budgetPaise) || budgetPaise < discountPaise ||
      (fulfillment && !['COLLECTION','DELIVERY'].includes(fulfillment))) return null;
  return { discountPaise,maxUses,maxUsesPerCustomer,budgetPaise,...(fulfillment && {fulfillment}) };
}

function message(value) {
  const { title,body,audience,limit,destination } = value ?? {};
  if (!string(title,1,80) || !string(body,1,500) || !audiences.has(audience) ||
      !positiveInt(limit) || !destinations.has(destination)) return null;
  return { title:title.trim(),body:body.trim(),audience,limit,destination };
}

export function publishingBody(input) {
  const { action,id,requestId,kind,key,scope,value,reason,revision,effectiveAt,expiresAt,kitchenId } = input;
  if (action === 'DESK') return { action };
  if (action === 'RESOLVE') return validId(kitchenId) ? { action,kitchenId } : null;
  if (typeof requestId !== 'string' || !uuid.test(requestId) || !string(reason,10,300)) return null;
  if (actions.has(action)) return validId(id) ? {action,id,requestId,reason:reason.trim()} : null;
  if (!['PREVIEW','DRAFT'].includes(action) || !Object.hasOwn(publishingKinds,kind) ||
      !Number.isSafeInteger(revision) || revision < 0 || !validId(key) || !validId(scope) ||
      (effectiveAt !== null && !iso(effectiveAt)) || (expiresAt !== null && !iso(expiresAt)) ||
      (effectiveAt && expiresAt && effectiveAt >= expiresAt)) return null;
  const common = {action,revision,kind,key,scope,effectiveAt,expiresAt,requestId,reason:reason.trim()};
  if (kind === 'COUPON' || kind === 'MESSAGE') {
    if (!code.test(key) || !expiresAt || (kind === 'MESSAGE' && scope !== 'GLOBAL')) return null;
    const payload = (kind === 'COUPON' ? coupon : message)(value);
    return payload ? { ...common,value:payload } : null;
  }
  if (kind === 'CONTENT' && scope !== 'GLOBAL') return null;
  if (!(value === null || typeof value === 'boolean' || Number.isSafeInteger(value) || string(value,1,16000))) return null;
  return { ...common,value };
}

export function scheduleFromIndia(value) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const time = Date.parse(value + ':00+05:30');
  if (!Number.isFinite(time)) return undefined;
  const check = new Date(time + 330 * 60000).toISOString().slice(0,16);
  return check === value ? new Date(time).toISOString() : undefined;
}
