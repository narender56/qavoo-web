import Link from 'next/link';
import { Intro } from '../../components/intro';
import { accountDeletionUrl } from '../../lib/contact-topics.mjs';

export const metadata = { title: 'Frequently asked questions' };

const questions = [
  ['Where is Qavoo available?', 'Qavoo is starting in Hyderabad. Set your location in the app to see any kitchens that serve your area.'],
  ['When is my order confirmed?', 'You send an order request first. If the kitchen accepts, pay by UPI in the app. Your order is confirmed after payment succeeds.'],
  ['Can I cancel an order?', 'You can cancel an unpaid request, including after the kitchen accepts it. Once you pay, you cannot cancel. For a problem with a paid order, contact us with your order number.'],
  ['What if the kitchen cancels?', 'Open the order to see the kitchen’s reason. If you paid, Qavoo automatically requests a full refund to your original payment method. Our target is to process it within 72 hours. Your bank may take longer to credit it. Check the order for updates or contact support if it is delayed.'],
  ['How does Qavoo round my bill?', 'After tax and fees, we round the total once to the nearest rupee. Below 50 paise we round down. At 50 paise or more we round up. ₹263.45 becomes ₹263, while ₹263.50 and ₹263.80 both become ₹264. Checkout shows the adjustment before you order.'],
  ['Do all kitchens deliver?', 'Delivery depends on the kitchen and your address. The app shows delivery where it is offered. Some kitchens are pickup only.'],
  ['Can I ask about ingredients or allergies?', 'Check the dish description and ask the kitchen before ordering if you need to verify an ingredient or how a dish is prepared.'],
  ['How do I become a kitchen partner?', 'Send an application with your locality and the food you cook. Applying does not list your kitchen or take it live.'],
];

const settlementQuestions = [
  ['When do kitchens get paid?', 'Qavoo schedules each kitchen’s eligible balance for settlement on the first calendar day of each month in the kitchen’s local time. Your bank or payment provider determines when the money arrives.'],
  ['How does rounding affect my payout?', 'When we round down, we deduct the difference from your earnings. When we round up, Qavoo receives the difference in addition to the platform fee. Rounding leaves GST unchanged. You can see the adjustment in the order details.'],
  ['Why is an order missing from my payout?', 'An order needs a confirmed payment and completed delivery or pickup. Unresolved disputes and payment checks can delay eligibility. Fully refunded orders are excluded. An order that becomes eligible after the payout is calculated carries forward.'],
  ['Where do I see my next settlement and past payouts?', 'In Qavoo Partner, open Payments. The next scheduled date appears above the earnings for your kitchen. Open Payout history and tap a payout to see its status, included orders, and any refund deductions.'],
];

export default function FAQPage() {
  return (
    <div className="wrap readable content-block">
      <Intro kicker="Help" title="Frequently asked questions" lead="Ordering, pickup, delivery and cooking with Qavoo." />
      <div className="faq-list">
        {questions.map(([question, answer]) => (
          <details key={question}><summary>{question}</summary><p>{answer}</p></details>
        ))}
      </div>
      <section id="partner-settlements">
        <h2>Kitchen partner settlements</h2>
        <div className="faq-list">
          {settlementQuestions.map(([question, answer]) => (
            <details key={question}><summary>{question}</summary><p>{answer}</p></details>
          ))}
        </div>
        <p><Link href="/partner/payment-terms">Read the partner payment and settlement terms</Link></p>
      </section>
      <Link className="button button-outline" href="/contact">Contact us</Link>
      <section id="legal-and-help">
        <h2>Legal &amp; help</h2>
        <p>In Qavoo or Qavoo Partner, open your profile, then Settings and Legal &amp; help to request account deletion.</p>
        <ul>
          <li><Link href="/privacy/customer">Qavoo privacy policy</Link></li>
          <li><Link href="/privacy/partner">Qavoo Partner privacy policy</Link></li>
          <li><Link href={accountDeletionUrl}>Request account deletion</Link></li>
        </ul>
      </section>
    </div>
  );
}
