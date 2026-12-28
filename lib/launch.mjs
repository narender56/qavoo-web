import { partnerApi } from './partner-api.mjs';

const rupees = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2});
const version = value => typeof value === 'string' && /^[a-zA-Z0-9._-]{1,100}$/.test(value);

function joiningFacts({ joiningFeePaise:normal, joiningFeeNowPaise:now }) {
  if (![normal, now].every(value => Number.isSafeInteger(value) && value >= 0)) return {};
  return { joining:{ free:now === 0, now:rupees.format(now / 100), before:normal > now ? rupees.format(normal / 100) : null } };
}

export function joiningTerms(facts) {
  const joining = facts?.joining;
  if (!joining) return 'We’ll confirm the joining fee before you join.';
  const before = joining.before ? ` right now instead of ${joining.before}` : '';
  return joining.free ? `Joining is free${before}.` : `The joining fee is ${joining.now}${before}.`;
}

export const joiningPurpose = 'A one-time fee for checking your documents and bank details, and getting your kitchen live on Qavoo.';

// Only these facts may leave the public server component. Never pass through
// staff catalog text, drafts, simulation state, or extra offers.
export function launchFacts(catalog) {
  const offer = Array.isArray(catalog?.offers) && catalog.offers.find(row => row?.id === 'LAUNCH');
  if (!offer || [offer.setupPaise,offer.monthlyPaise,offer.totalPaise,offer.taxPaise].some(value => value !== 0)
    || !version(catalog.termsVersion) || !Number.isFinite(Date.parse(catalog.effectiveAt))
    || !Number.isSafeInteger(catalog.platformFeePaise) || catalog.platformFeePaise < 0
    || !Number.isInteger(catalog.gstBasisPoints) || catalog.gstBasisPoints < 0 || catalog.gstBasisPoints > 10000) return null;
  return {
    version:catalog.termsVersion,
    effective:Date.parse(catalog.effectiveAt) === 0 ? null : new Date(catalog.effectiveAt).toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}),
    fee:rupees.format(catalog.platformFeePaise / 100),
    tax:catalog.gstBasisPoints / 100 + '%',
    ...(Number.isInteger(catalog.platformFeeGstBasisPoints) && catalog.platformFeeGstBasisPoints > 0 &&
      catalog.platformFeeGstBasisPoints <= 10000 && { feeTax:catalog.platformFeeGstBasisPoints / 100 + '%' }),
    ...(Number.isInteger(catalog.kitchenCommissionBasisPoints) && catalog.kitchenCommissionBasisPoints >= 0 &&
      catalog.kitchenCommissionBasisPoints <= 10000 && { commission:catalog.kitchenCommissionBasisPoints / 100 + '%', commissionBasisPoints:catalog.kitchenCommissionBasisPoints }),
    ...(Number.isInteger(catalog.commissionGstBasisPoints) && catalog.commissionGstBasisPoints > 0 &&
      catalog.commissionGstBasisPoints <= 10000 && { commissionTax:catalog.commissionGstBasisPoints / 100 + '%', commissionTaxBasisPoints:catalog.commissionGstBasisPoints }),
    ...joiningFacts(catalog),
  };
}

export async function publishedLaunch() {
  const {data} = await partnerApi('/commercial/plans');
  return launchFacts(data);
}

export const launchTerms = facts =>
  'Applying and setting up your own menu are free. ' + joiningTerms(facts) + ' ' +
  'The joining fee covers checking your documents and bank details, and getting your kitchen live on Qavoo. You pay it once. ' +
  (facts?.commission ? `Qavoo deducts a ${facts.commission} commission${facts.commissionTax ? `, plus ${facts.commissionTax} GST on the commission,` : ''} from the kitchen’s earnings on completed orders. `
    : 'Qavoo deducts a commission from kitchen earnings on completed orders. View the current rate in Partner Payments. ') +
  'There is no monthly subscription charge. You can set your prices and availability, manage orders and see monthly statements.';
export const onboardingTerms = 'Applying is free and does not commit you to a purchase. After approval, choose Launch and review the terms in Qavoo Partner. Complete your menu, hours and payout verification, activate your kitchen and open it for orders. New charges require your consent.';
export const feeTerms = facts => facts
  ? 'The customer pays a ' + facts.fee + ' platform fee' + (facts.feeTax ? ' plus ' + facts.feeTax + ' GST' : '') + ' once per order. Checkout lists ' + facts.tax + ' GST on the item subtotal and the rounding adjustment separately.'
  : 'The customer sees the platform fee, GST and rounding separately at checkout. Current rates are temporarily unavailable here.';
export const effectiveTerms = facts => facts
  ? 'Launch terms ' + facts.version + (facts.effective ? ' · Effective ' + facts.effective + ' IST' : ' · Initial agreement')
  : 'Review the current version and effective date in Qavoo Partner before accepting.';
