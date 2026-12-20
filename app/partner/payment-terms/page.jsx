import { effectiveTerms, feeTerms, launchTerms, onboardingTerms, publishedLaunch } from '../../../lib/launch.mjs';
import { Policy } from '../../../components/policy';
import { policies } from '../../../lib/policies.mjs';
import { publishedSite, withOperationalDefaults, withPublishedPolicy } from '../../../lib/published-site.mjs';
import '../../../components/partner-wizard.css';

export const metadata = { title: 'Partner payment and settlement terms' };

export const dynamic = 'force-dynamic';
export default async function PartnerPaymentTermsPage() {
  const [site, facts] = await Promise.all([publishedSite(), publishedLaunch()]);
  const base = policies['/partner/payment-terms'];
  const policy = withPublishedPolicy({ ...base, sections:withOperationalDefaults(base.sections,site) }, site.paymentTerms);
  return <Policy className="partner-related" policy={{ ...policy, sections:[
    ['Pricing per kitchen',launchTerms(facts) + ' ' + effectiveTerms(facts),'commission'],
    ['Choosing your plan',onboardingTerms],
    ['What customers pay',feeTerms(facts)],
    ['Existing agreements', 'Launch does not renew into a paid plan. Your accepted terms and receipts stay attached to the original agreement. Check your service scope, tax breakdown and total in Qavoo Partner before accepting any change.'],
    ['Cancellations and service disputes', 'If an existing setup service has not been delivered, request cancellation in Qavoo Partner. A confirmed payment for an unfulfilled, cancelled service is eligible for a full refund. If delivery is disputed, contact support with your receipt so the team can review the work. Provider confirmation and bank credit are separate.'],
    ...policy.sections,
  ]}}/>;
}
