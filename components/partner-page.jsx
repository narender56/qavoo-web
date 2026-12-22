import { randomUUID } from 'node:crypto';
import Image from 'next/image';
import Link from 'next/link';
import { submitEnquiry } from '../app/actions';
import { kitchenRules } from '../lib/kitchen-terms.mjs';
import { acceptingApplications, registrationNotice } from '../lib/published-site.mjs';
import { AppStoreLinks } from './app-store-links';
import { EnquiryForm } from './enquiry-form';
import { Intro } from './intro';
import { CommissionHighlight, JoiningFee, KitchenPricing } from './kitchen-pricing';

const steps = [
  ['Sign up', 'Send your details here or in the Qavoo Partner app.'],
  ['We review', 'Our team calls you and checks your documents and address.'],
  ['Set up your menu', 'Add dishes, prices, opening hours and your payout account in the app.'],
  ['Start selling', 'Turn on orders. Customers pay first, then collect from you.'],
];

export function PartnerPage({ launch, site = {}, phoneVerification }) {
  const open = acceptingApplications(site);
  return <div className="kp">
    <section className="wrap kp-hero">
      <div>
        <Intro kicker="Kitchen partners" title={<>Sell your food <em>with Qavoo</em></>}
          lead="Cook what you’re good at, set your own prices and let neighbours collect it from your kitchen." />
        <CommissionHighlight launch={launch} />
        <div className="actions">
          <a className="button" href="#kitchen-application">{open ? 'Sign up online' : 'New applications paused'}</a>
          <a className="button button-outline" href="#commission">See pricing</a>
        </div>
        <div className="kp-app">
          <p>Or sign up in the Qavoo Partner app</p>
          <AppStoreLinks site={site} partner />
        </div>
      </div>
      <Image src="/assets/kitchen.jpg" alt="Paneer curry with rice" width={504} height={504} loading="eager" unoptimized />
    </section>

    <section className="kp-section kp-band" aria-labelledby="steps-heading">
      <div className="wrap">
        <div className="kp-heading"><h2 id="steps-heading">How it works</h2></div>
        <ol className="kp-steps">{steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
      </div>
    </section>

    <div className="wrap kp-section">
      <KitchenPricing launch={launch} title={site.publicPlanTitle} description={site.publicPlanDescription}>
        <div className="kp-links">
          <Link href="/partner/payment-terms">Pricing and payment details</Link>
          <Link href="/faq#partner-settlements">Questions about payments</Link>
        </div>
      </KitchenPricing>
    </div>

    <section className="kp-section kp-band" id="kitchen-rules" aria-labelledby="rules-heading">
      <div className="wrap">
        <div className="kp-heading">
          <h2 id="rules-heading">Safe food comes first</h2>
          <p>Every kitchen on Qavoo has to follow these rules.</p>
        </div>
        <ul className="kp-rules">{kitchenRules.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ul>
        <div className="kp-notices">
          <div><h3>We do surprise checks</h3><p>We can check your kitchen without telling you first. If it isn’t clean or safe, we can pause or remove it.</p></div>
          <div><h3>You’re responsible for your food</h3><p>If it’s proven that your food made someone ill or worse, your kitchen is responsible, including for compensation and legal costs.</p></div>
        </div>
        <div className="kp-links"><Link href="/partner/kitchen-terms">Read the full kitchen terms</Link></div>
      </div>
    </section>

    <section className="wrap kp-section kp-signup" aria-labelledby="signup-heading">
      <div>
        <h2 id="signup-heading">Join Qavoo</h2>
        <p className="kp-muted">It takes about two minutes. We’ll call you to finish the rest.</p>
        {launch?.joining && <p className="kp-joining">Joining fee <JoiningFee joining={launch.joining} /></p>}
        <ul className="kp-need">
          <li>Your mobile number</li>
          <li>Your kitchen’s name and area</li>
          <li>Your FSSAI registration, or ask us for help getting one</li>
        </ul>
        <div className="kp-status">
          <h3>Already applied?</h3>
          <p><Link href="/partner/track">Check your status in the app</Link></p>
        </div>
      </div>
      {open ? <EnquiryForm path="/partner" action={submitEnquiry.bind(null, '/partner', false)}
        submissionId={randomUUID()} phoneVerification={phoneVerification} />
        : <section id="kitchen-application" className="form-card">
          <h2>New applications paused</h2><p>{registrationNotice(site)}</p>
          <Link className="button button-outline" href="/contact">Contact us</Link>
        </section>}
    </section>
  </div>;
}
