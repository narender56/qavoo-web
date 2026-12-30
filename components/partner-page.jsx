import Image from 'next/image';
import Link from 'next/link';
import { partnerEmail } from '../lib/contact-emails.mjs';
import { kitchenRules } from '../lib/kitchen-terms.mjs';
import { acceptingApplications, registrationNotice } from '../lib/published-site.mjs';
import { AppStoreLinks } from './app-store-links';
import { Intro } from './intro';
import { JumpLink } from './jump-link';
import { CommissionHighlight, JoiningFee, KitchenPricing } from './kitchen-pricing';

const steps = [
  ['Sign up', 'Send your kitchen details in the Qavoo Partner app.'],
  ['We review', 'Our team calls you and checks your documents and address.'],
  ['Set up your menu', 'Add dishes, prices, opening hours and your payout account in the app.'],
  ['Start selling', 'Turn on orders. Customers pay first, then collect from you.'],
];

export function PartnerPage({ launch, site = {} }) {
  const open = acceptingApplications(site);
  return <div className="kp">
    <section className="wrap kp-hero">
      <div>
        <Intro kicker="Kitchen partners" title={<>Sell your food <em>with Qavoo</em></>}
          lead="Cook what you’re good at, set your own prices and let neighbours collect it from your kitchen." />
        <CommissionHighlight launch={launch} />
        <div className="actions">
          <JumpLink className="button" to="sign-up">{open ? 'Sign up in the app' : 'New applications paused'}</JumpLink>
          <JumpLink className="button button-outline" to="commission">See pricing</JumpLink>
        </div>
        {site.deliveryPartnersEnabled && <p className="kp-muted">Want to deliver instead? <Link href="/join">See how to join</Link></p>}
      </div>
      <Image src="/assets/kitchen.jpg" alt="Paneer curry with rice" width={504} height={504} loading="eager" unoptimized />
    </section>

    <section className="kp-section kp-band" aria-labelledby="steps-heading">
      <div className="wrap">
        <div className="kp-heading"><h2 id="steps-heading">How it works</h2></div>
        <ol className="kp-steps">{steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
        <div className="kp-links"><Link href="/partner/fssai">FSSAI and how we approve kitchens</Link></div>
      </div>
    </section>

    <div className="wrap kp-section">
      <KitchenPricing launch={launch} title={site.publicPlanTitle} description={site.publicPlanDescription}>
        <div className="kp-links">
          <Link href="/partner/payment-terms">Pricing and payment details</Link>
          <Link href="/faq">Questions about payments</Link>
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

    <section className="wrap kp-section kp-signup" id="sign-up" aria-labelledby="signup-heading">
      <div>
        <h2 id="signup-heading">Join Qavoo</h2>
        {launch?.joining && <p className="kp-joining">Joining fee <JoiningFee joining={launch.joining} /></p>}
        <p className="kp-muted">Have these ready:</p>
        <ul className="kp-need">
          <li>Your mobile number</li>
          <li>Your kitchen’s name and pickup address</li>
          <li><span>Your FSSAI registration or licence number. <Link href="/partner/fssai">What it is and how to get it</Link></span></li>
        </ul>
      </div>
      <div className="form-card">
        <h3>{open ? 'Sign up in the Qavoo Partner app' : 'New applications paused'}</h3>
        {open ? <ol className="kp-app-steps">
          <li>Download Qavoo Partner</li>
          <li>Tap <strong>Join as a partner</strong>, then <strong>Kitchen partner</strong></li>
          <li>Fill in your kitchen details and send them</li>
        </ol> : <p>{registrationNotice(site)}</p>}
        <AppStoreLinks site={site} partner />
        <p className="kp-muted">Already applied? Log in to the Qavoo Partner app to see your status.</p>
        <p className="kp-muted">Can’t use the app? <Link href="/contact?topic=kitchen-location">Contact us</Link> or email <a href={'mailto:' + partnerEmail}>{partnerEmail}</a>.</p>
      </div>
    </section>
  </div>;
}
