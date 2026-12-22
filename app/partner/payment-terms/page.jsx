import Link from 'next/link';
import { feeTerms, launchTerms, onboardingTerms, publishedLaunch } from '../../../lib/launch.mjs';
import { KitchenPricing } from '../../../components/kitchen-pricing';
import { policies } from '../../../lib/policies.mjs';
import { publishedSite, withOperationalDefaults, withPublishedPolicy } from '../../../lib/published-site.mjs';
import '../partner.css';

export const metadata = { title: 'Kitchen pricing and payments' };

export const dynamic = 'force-dynamic';
export default async function PartnerPaymentTermsPage() {
  const [site, facts] = await Promise.all([publishedSite(), publishedLaunch()]);
  const base = policies['/partner/payment-terms'];
  const policy = withPublishedPolicy({ ...base, sections:withOperationalDefaults(base.sections,site) }, site.paymentTerms);
  const day = site.settlementDay || 1;
  const sections = [
    ...policy.sections,
    ['Pricing per kitchen', launchTerms(facts)],
    ['Choosing your plan', onboardingTerms],
    ['What customers pay', feeTerms(facts)],
    ['Existing agreements', 'Launch does not renew into a paid plan. Your accepted terms and receipts stay attached to the original agreement. Check your service scope, tax breakdown and total in Qavoo Partner before accepting any change.'],
    ['Cancellations and service disputes', 'If an existing setup service has not been delivered, request cancellation in Qavoo Partner. A confirmed payment for an unfulfilled, cancelled service is eligible for a full refund. If delivery is disputed, contact support with your receipt so the team can review the work. Provider confirmation and bank credit are separate.'],
  ];
  return <article className="kp">
    <header className="wrap kp-page-head">
      <p className="eyebrow">Kitchen partners</p>
      <h1>{policy.title}</h1>
      <p className="lead">{policy.note}</p>
    </header>
    <div className="wrap"><KitchenPricing launch={facts} /></div>
    <section className="wrap kp-section" aria-labelledby="paid-heading">
      <div className="kp-heading"><h2 id="paid-heading">When you get paid</h2></div>
      <ol className="kp-steps">
        <li><h3>Customer pays</h3><p>They pay by UPI before you start cooking.</p></li>
        <li><h3>They collect</h3><p>Enter their pickup code and the order counts towards your earnings.</p></li>
        <li><h3>We add it up</h3><p>Follow your earnings, commission and refunds in Payments.</p></li>
        <li><h3>We pay you</h3><p>{day === 1 ? 'On the 1st of every month' : `On day ${day} of every month`}, to your verified account.</p></li>
      </ol>
    </section>
    <section className="kp-section kp-band" aria-labelledby="terms-heading">
      <div className="wrap">
        <div className="kp-heading"><h2 id="terms-heading">The full payment terms</h2><p>Tap a topic to read it.</p></div>
        <div className="kp-details">{sections.map(([title, copy], index) =>
          <details key={index}><summary>{title}</summary><p className="published-copy">{copy}</p></details>)}</div>
        <div className="kp-links">
          <Link href="/partner/kitchen-terms">Kitchen terms and food safety</Link>
          <Link href="/faq#partner-settlements">How partner settlements work</Link>
          <Link href="/contact">Contact us</Link>
        </div>
      </div>
    </section>
  </article>;
}
