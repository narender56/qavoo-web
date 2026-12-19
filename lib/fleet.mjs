const id = value => typeof value === 'string' && /^[a-z\d][a-z\d_-]{0,99}$/i.test(value);
const uuid = value => typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value);
const version = value => Number.isSafeInteger(value) && value >= 0;
const amount = value => version(value) && value <= 1000000000;
const short = (value,min,max) => typeof value === 'string' && value.trim().length >= min && value.length <= max;
const phone = value => typeof value === 'string' && /^\+91[6-9]\d{9}$/.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const evidence = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._/-]{2,79}$/i.test(value);
export const rateFields = {
  basePaise:'Base pay (₹)', includedMeters:'Included distance (metres)', perKmPaise:'Pay per extra km (₹)',
  waitingPerMinutePaise:'Approved waiting per minute (₹)', peakPaise:'Peak add-on (₹)',
  weatherPaise:'Weather add-on (₹)', cancelPaise:'Cancellation pay (₹)', maxTipPaise:'Maximum simulated tip (₹)',
};
export const riderStages = {
  OPEN:'Awaiting rider', OFFERED:'Offer pending', ACCEPTED:'Accepted', AT_KITCHEN:'At kitchen',
  PICKED_UP:'Picked up', EN_ROUTE:'On the way', ARRIVED:'At the destination', WAITING:'Waiting for customer',
  DELIVERED:'Delivered', REVIEW:'Issue under review', RETURN_APPROVED:'Return approved', RETURNED:'Returned',
  CLOSED:'Closed without delivery',
};
export const riderActions = {
  ACCEPT:'Accept delivery', DECLINE:'Decline offer', ARRIVE_KITCHEN:'I’m at the kitchen',
  EN_ROUTE:'Start delivery', ARRIVE:'I’ve arrived', WAIT:'Waiting for customer',
  DELIVER:'Verify delivery code', REPORT:'Report a problem', RETURN:'Confirm return to kitchen',
};
export const riderIssues = {
  RIDER_UNAVAILABLE:'Unable to continue the trip', UNREACHABLE:'Could not reach the customer',
  WRONG_ADDRESS:'Address problem', HANDOFF_FAILED:'Handoff could not be completed',
  SAFETY:'Safety concern',
};
export const vehicles = { BICYCLE:'Bicycle', MOTORCYCLE:'Motorcycle or scooter', SCOOTER:'Scooter' };
export const fleetChecks = {identity:'Identity',vehicle:'Vehicle and required documents',training:'Training',payout:'Simulated payout destination'};
export const fleetLabel = status => riderStages[status] || String(status || '').toLowerCase().replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
export function canViewFleet(grants) {
  return grants.some(grant => ['GLOBAL','ZONE'].includes(grant.scope.type) &&
    grant.permissions.some(permission => ['fleet.read','fleet.payoutRead'].includes(permission)));
}

export function riderAuth(action, data) {
  if (!phone(data.phone) || !short(data.password,12,128) ||
      (action === 'ACTIVATE' && (typeof data.code !== 'string' || !/^[a-f\d]{64}$/.test(data.code.trim())))) return null;
  return { phone:data.phone,password:data.password, ...(action === 'ACTIVATE' && { code:data.code.trim() }) };
}
export function intakeBody(data) {
  if (!uuid(data.requestId) || !short(data.name,2,80) || !phone(data.phone) ||
      !id(data.zoneId) || !Object.hasOwn(vehicles,data.vehicle) || data.consent !== true) return null;
  return { requestId:data.requestId,name:data.name.trim(),phone:data.phone,zoneId:data.zoneId,vehicle:data.vehicle,consent:true };
}
export function trackerBody(data) {
  const { action,id:caseId,phone:mobile,intakeKey,version:rev,vehicle,reason } = data;
  if (!id(caseId) || !phone(mobile) || !short(intakeKey,24,90)) return null;
  const body = {id:caseId,phone:mobile,intakeKey};
  if (action === 'STATUS') return body;
  if (!version(rev)) return null;
  if (action === 'CORRECT' && Object.hasOwn(vehicles,vehicle)) return {...body,action,version:rev,vehicle};
  if (['APPEAL','APPEAL_SUSPENSION'].includes(action) && short(reason,10,300)) return {...body,action,version:rev,reason:reason.trim()};
  return null;
}

export function riderJobBody(data) {
  const { action,id:job,version:rev,requestId,available,code,issue,lat,lng,observedAt } = data;
  if (action === 'LOGOUT') return {action};
  if (!uuid(requestId) || !version(rev)) return null;
  if (action === 'AVAILABILITY') return typeof available === 'boolean' ? {action,requestId,version:rev,available} : null;
  if (action === 'DISPATCH_LOCATION_OFF') return {action,requestId,version:rev};
  if (action === 'DISPATCH_LOCATION') return Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && short(observedAt,20,40) && Number.isFinite(Date.parse(observedAt))
    ? {action,requestId,version:rev,lat,lng,observedAt} : null;
  if (!id(job)) return null;
  const body = {action,id:job,version:rev,requestId};
  if (action === 'LOCATION') return Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && short(observedAt,20,40) && Number.isFinite(Date.parse(observedAt)) ?
    {...body,lat,lng,observedAt} : null;
  if (action === 'LOCATION_OFF') return body;
  if (!Object.hasOwn(riderActions,action)) return null;
  if (action === 'REPORT') return Object.hasOwn(riderIssues,issue) ? {...body,issue} : null;
  if (action === 'DELIVER') return typeof code === 'string' && /^\d{6}$/.test(code) ? {...body,code} : null;
  return body;
}

export function adminFleetBody(data) {
  const {action,id:recordId,version:rev,requestId,name,cityCode,enabled,deliveryFeePaise,rates,decision,
    reason,checks,riderId,amountPaise,cycle,result,evidenceRef,kitchenIds,documentsExpireAt,destinationHint,
    peak,weather,tipPaise} = data;
  if (!uuid(requestId)) return null;
  if (action === 'PREPARE_PAYOUT') return id(riderId) && (!cycle || date(cycle)) ?
    {action,requestId,riderId,...(cycle && {cycle})} : null;
  if (!id(recordId) || !version(rev)) return null;
  const body = {action,id:recordId,version:rev,requestId};
  if (action === 'SAVE_ZONE') {
    if (!short(name,2,80) || typeof cityCode !== 'string' || !/^[A-Z]{2}\/[A-Z0-9]{2,6}\/[A-Z0-9][A-Z0-9_-]+$/.test(cityCode) ||
        typeof enabled !== 'boolean' || !amount(deliveryFeePaise) || !rates || !Array.isArray(kitchenIds) ||
        kitchenIds.length > 100 || !kitchenIds.every(id) || enabled && !kitchenIds.length ||
        !Object.keys(rateFields).every(key => (key === 'maxTipPaise' && rates[key] == null) || amount(rates[key]))) return null;
    return {...body,name:name.trim(),cityCode,enabled,deliveryFeePaise,kitchenIds,
      rates:Object.fromEntries(Object.keys(rateFields).filter(key => rates[key] != null).map(key => [key,rates[key]]))};
  }
  if (action === 'ASSIGN') return id(riderId) && (tipPaise == null || amount(tipPaise))
    ? {...body,riderId,...(peak === true && {peak}),...(weather === true && {weather}),...(tipPaise != null && {tipPaise})} : null;
  if (action === 'REVIEW_SUSPENSION_APPEAL') return ['UPHOLD','REINSTATE'].includes(decision) && short(reason,10,300)
    ? {...body,decision,reason:reason.trim()} : null;
  if (action === 'REVIEW_APPLICATION') {
    if (!['APPROVE','REJECT','NEEDS_INFO'].includes(decision) || !short(reason,10,300)) return null;
    if (decision === 'APPROVE' && (!checks || !Object.keys(fleetChecks).every(key => checks[key] === true) ||
        !short(documentsExpireAt,10,40) || !Number.isFinite(Date.parse(documentsExpireAt)) ||
        !short(destinationHint,4,50) || !/[•*]{2,}/.test(destinationHint))) return null;
    return {...body,decision,reason:reason.trim(),
      ...(decision === 'APPROVE' && {checks:Object.fromEntries(Object.keys(fleetChecks).map(key => [key,true])),
        documentsExpireAt,destinationHint})};
  }
  if (['SUSPEND','REINSTATE','VERIFY_RIDER','AUTHORIZE_RETURN','RETRY','HOLD_PAYOUT','RELEASE_PAYOUT_HOLD'].includes(action)) {
    if (!short(reason,10,300)) return null;
    if (action === 'VERIFY_RIDER' && (!short(documentsExpireAt,20,40) || !Number.isFinite(Date.parse(documentsExpireAt)))) return null;
    return {...body,reason:reason.trim(),...(action === 'VERIFY_RIDER' && {documentsExpireAt})};
  }
  if (action === 'APPROVE_COMPENSATION') return short(reason,10,300) && amount(amountPaise) && amountPaise > 0 ?
    {...body,reason:reason.trim(),amountPaise} : null;
  if (['APPROVE_PAYOUT','SUBMIT_PAYOUT','VOID_PAYOUT','REISSUE_INVITE'].includes(action)) return body;
  if (action === 'PAYOUT_RESULT') return ['UNKNOWN','FAILED','CONFIRMED','RETURNED'].includes(result) &&
    (result === 'UNKNOWN' || evidence(evidenceRef)) ? {...body,result,...(result !== 'UNKNOWN' && {evidenceRef})} : null;
  if (action === 'MATCH_PAYOUT') return evidence(evidenceRef) && amount(amountPaise) ? {...body,evidenceRef,amountPaise} : null;
  return null;
}
