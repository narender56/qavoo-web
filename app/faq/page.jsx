import Link from 'next/link';
import { Intro } from '../../components/intro';

export const metadata = { title: 'Frequently asked questions' };

const questions = [
  ['Where is Qavoo available?', 'Qavoo is starting in Hyderabad. Set your location in the app to see any kitchens that serve your area.'],
  ['When is my order confirmed?', 'You send an order request first. If the kitchen accepts, pay by UPI in the app. Your order is confirmed after payment succeeds.'],
  ['Can I cancel an order?', 'You can cancel an unpaid request, including after the kitchen accepts it. After payment succeeds, the app offers a 30-second window to cancel and request a refund. If there is a payment or order problem, use the contact form.'],
  ['Do all kitchens deliver?', 'Delivery depends on the kitchen and your address. The app shows delivery where it is offered. Some kitchens are pickup only.'],
  ['Can I ask about ingredients or allergies?', 'Check the dish description and ask the kitchen before ordering if you need to verify an ingredient or how a dish is prepared.'],
  ['How do I become a kitchen partner?', 'Send an application with your locality and the food you cook. Applying does not list your kitchen or take it live.'],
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
      <Link className="button button-outline" href="/contact">Contact us</Link>
    </div>
  );
}
