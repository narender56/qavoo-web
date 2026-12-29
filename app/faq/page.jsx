import { effectiveTerms, feeTerms, launchTerms, onboardingTerms, publishedLaunch } from '../../lib/launch.mjs';
import Link from 'next/link';
import { Intro } from '../../components/intro';
import { accountDeletionUrl } from '../../lib/contact-topics.mjs';
import { cityNames, publishedSite, sectionsFromText, withOperationalDefaults } from '../../lib/published-site.mjs';

export const metadata = { title: 'Frequently asked questions' };

const questions = [
  ['Where is Qavoo available?', 'Qavoo is starting in Hyderabad. Set your location in the app to see any kitchens that serve your area.'],
  ['When is my order confirmed?', 'Pay by UPI at checkout. After payment succeeds, the kitchen either confirms automatically or reviews and accepts the order. If the kitchen needs to confirm manually, it has 2 minutes from receiving the paid order. After that, the order expires and Qavoo automatically requests a full refund.'],
  ['Can I cancel an order?', 'You can cancel for a full refund at any time before the kitchen accepts, and always during the first 30 seconds after payment succeeds, even if the order confirms automatically. After that you can still cancel, but the cancellation fee is the full order amount, because the kitchen may already be preparing your food. The app shows what you will get back before you confirm. The kitchen can start preparing after it accepts and those seconds have passed. If it doesn’t start within 5 minutes, Qavoo cancels the order and automatically requests a full refund. The kitchen can ask once for 5 to 20 more minutes. You then have 3 minutes to wait or cancel for a full refund. If you don’t answer, Qavoo cancels the order and automatically requests a full refund. If you agree to wait, you can still cancel for a full refund until the kitchen starts preparing. If there is a problem after that, report an issue from your order.'],
  ['Why is a kitchen busy?', 'Each kitchen can limit how many orders it handles at once. When it reaches its limit, you can still look at the menu but not order. It takes orders again as soon as one is ready or cancelled, so try again in a few minutes.'],
  ['What if the kitchen declines or cancels?', 'If the kitchen declines or cancels because it cannot fulfil your order, Qavoo automatically requests a full refund to your original payment method. Check your order for the reason and refund updates. Our target is to process the refund within 72 hours of initiation. Your bank may take longer to credit it.'],
  ['How does Qavoo round my bill?', 'After tax and fees, we round the total once to the nearest rupee. Below 50 paise we round down. At 50 paise or more we round up. ₹263.45 becomes ₹263, while ₹263.50 and ₹263.80 both become ₹264. Checkout shows the adjustment before you order.'],
  ['How do I get my order?', 'You collect it from the kitchen. The app shows the pickup address and tells you when your order is ready. Show your six-digit pickup code when you arrive.'],
  ['Can I ask about ingredients or allergies?', 'Check the dish description and ask the kitchen before ordering if you need to verify an ingredient or how a dish is prepared.'],
  ['How do I become a kitchen partner?', 'Sign up in the Qavoo Partner app. You need to follow our kitchen hygiene rules and have a valid FSSAI registration or licence. Applying does not list your kitchen or take it live.'],
];

const settlementQuestions = [
  ['When do kitchens get paid?', 'Qavoo schedules each kitchen’s eligible balance for settlement on the first calendar day of each month in the kitchen’s local time. Your bank or payment provider determines when the money arrives.'],
  ['How does rounding affect my payout?', 'When we round down, we deduct the difference from your earnings. When we round up, Qavoo receives the difference in addition to the platform fee. Rounding leaves GST unchanged. You can see the adjustment in the order details.'],
  ['Why is an order missing from my payout?', 'An order needs a confirmed payment and a completed pickup. Unresolved disputes and payment checks can delay eligibility. Fully refunded orders are excluded. An order that becomes eligible after the payout is calculated carries forward.'],
  ['Where do I see my next settlement and past payouts?', 'In Qavoo Partner, open Payments. The next scheduled date appears above the earnings for your kitchen. Open Payout history and tap a payout to see its status, included orders, and any refund deductions.'],
];

export const dynamic = 'force-dynamic';
export default async function FAQPage() {
  const [site, facts] = await Promise.all([publishedSite(), publishedLaunch()]);
  const cities = cityNames(site.serviceCities);
  const published = sectionsFromText(site.faqContent);
  const defaults = withOperationalDefaults(questions, site);
  if (cities.length) {
    defaults[0][1] = 'Qavoo serves ' + cities.join(', ') + '. Set your location in the app to see kitchens in your area.';
  }
  const partnerQuestions = [
    ['What does it cost to join?', launchTerms(facts) + ' ' + effectiveTerms(facts)],
    ['Can my restaurant set up its own menu?', onboardingTerms],
    ['Who pays the platform fee?', feeTerms(facts)],
    ['How do I cancel or dispute a setup charge?', 'Launch has no setup charge or recurring payment. If you have an existing service agreement, check its receipt and cancellation terms in Qavoo Partner. Contact support from the app with your receipt reference for a refund or dispute.'],
    ...withOperationalDefaults(settlementQuestions, site),
  ];
  return (
    <div className="wrap readable content-block">
      <Intro kicker="Help" title="Frequently asked questions" lead="Ordering, pickup and cooking with Qavoo." />
      <div className="faq-list">
        {(published.length ? published : defaults).map(([question, answer], index) => (
          <details key={index}><summary>{question}</summary><p className="published-copy">{answer}</p></details>
        ))}
      </div>
      <section id="partner-settlements">
        <h2>Kitchen partner pricing &amp; settlements</h2>
        <div className="faq-list">
          {partnerQuestions.map(([question, answer]) => (
            <details key={question}><summary>{question}</summary><p>{answer}</p></details>
          ))}
        </div>
        <p><Link href="/partner/payment-terms">Read about kitchen pricing and payments</Link></p>
        <p><Link href="/partner/fssai">Read about FSSAI and kitchen approval</Link></p>
      </section>
      <Link className="button button-outline" href="/contact">Contact us</Link>
      <section id="legal-and-help">
        <h2>Legal &amp; help</h2>
        <p>In Qavoo or Qavoo Partner, open your profile, then Settings and Legal &amp; help to deactivate or delete your account.</p>
        <ul>
          <li><Link href="/privacy/customer">Qavoo privacy policy</Link></li>
          <li><Link href="/privacy/partner">Qavoo Partner privacy policy</Link></li>
          <li><Link href={accountDeletionUrl}>Request account deletion</Link></li>
        </ul>
      </section>
    </div>
  );
}
