import { effectiveTerms, feeTerms } from '../lib/launch.mjs';
import { randomUUID } from 'node:crypto';
import Image from 'next/image';
import Link from 'next/link';
import { submitEnquiry } from '../app/actions';
import { openSubmissions, submissionIdPattern } from '../lib/submissions.mjs';
import { accountDeletionUrl } from '../lib/contact-topics.mjs';
import { acceptingApplications, registrationNotice } from '../lib/published-site.mjs';
import { AppStoreLinks } from './app-store-links';
import { EnquiryForm } from './enquiry-form';
import { PartnerWizard } from './partner-wizard';
import { Intro } from './intro';

function getReceipt(path, reference) {
  if (typeof reference !== 'string' || !submissionIdPattern.test(reference)) return;
  const store = openSubmissions();
  try {
    return store.receipt(path, reference);
  } finally {
    store.close();
  }
}

export function EnquiryPage({ path, reference, launch, site = {}, deleteAccount = false, initialTopic, partnerWizard }) {
  const partner = path === '/partner';
  const open = !partner || acceptingApplications(site);
  const receipt = !partner && getReceipt(path, reference);
  if (receipt) {
    return (
      <div className="wrap readable content-block">
        <h1>{receipt.deleteAccount ? 'Account deletion request received' : 'Message received'}</h1>
        <p className="lead">
          {receipt.deleteAccount
            ? 'This request starts an identity check. It won’t change or delete an account automatically.'
            : 'Thanks for getting in touch. Keep this reference for any follow-up.'}
        </p>
        {receipt.pending && <p>Your request is saved locally. Reopen this receipt after support reconnects to check for a case reference.</p>}
        <p>{receipt.caseId ? 'Support case reference' : 'Website reference'}</p>
        <p className="reference">{receipt.caseId || reference}</p>
        {receipt.caseId && <p>If you provided your registered number, use this reference in the same app to verify ownership and follow the case.</p>}
        <Link className="button" href="/">Back to Qavoo</Link>
      </div>
    );
  }

  if (partner) return (
    <div className="wrap partner-signup">
      <div className="partner-intro">
        <Intro
          kicker="Kitchen partners"
          title={<>Grow your kitchen <em>with Qavoo</em></>}
          lead="Set your own prices and offers, manage pickup and delivery, and track your monthly settlements."
        />
        {open ? <a className="partner-start" href="#kitchen-application">Join Qavoo for free <span aria-hidden="true">↓</span></a> :
          <Link className="partner-start" href="/partner/track">Track an existing application</Link>}
      </div>
      <div className="partner-form">
        {open && partnerWizard ? <PartnerWizard {...partnerWizard} submissionId={randomUUID()}/> : open ? <EnquiryForm
          path={path} action={submitEnquiry.bind(null,path,false)} submissionId={randomUUID()}
        /> : <section id="kitchen-application" className="form-card">
          <h2>New applications paused</h2><p>{registrationNotice(site)}</p>
          <Link className="button button-outline" href="/contact">Contact us</Link>
        </section>}
      </div>
      <aside className="partner-context" aria-label="Partner signup information">
        <section className="launch-offer" aria-labelledby="launch-heading">
          <h2 id="launch-heading">{site.publicPlanTitle || 'Free self-service setup'}</h2>
          <p>{site.publicPlanDescription || 'Launch · Self-service for every kitchen, including restaurants.'}</p>
          <dl>
            {[['Application','₹0'],['Self-service setup','₹0'],['Monthly subscription','None'],
              ['Order commission', launch?.commission ?? 'See Partner Payments']].map(([key,value]) =>
              <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
          </dl>
          <p>{feeTerms(launch)}</p>
          <small>{effectiveTerms(launch)}</small>
          <div className="partner-links"><Link href="/partner/payment-terms">Payment terms</Link><Link href="/faq#partner-settlements">Partner FAQ</Link></div>
        </section>
        <p className="launch-next">We’ll verify your phone and kitchen location before you can sign in. After approval, choose Launch in Qavoo Partner and complete payout verification. Request any address changes in the app.</p>
        <AppStoreLinks site={site} partner />
        <Image className="form-photo" src="/assets/kitchen.jpg" alt="A home-cooked meal being prepared" width={504} height={504} unoptimized />
      </aside>
    </div>
  );

  return (
    <div className="wrap form-layout">
      <div className="form-intro">
        {deleteAccount ? (
          <>
            <Intro
              kicker="Contact Qavoo"
              title="Delete your Qavoo account"
              lead="Use this form to request deletion of your account and its associated personal data."
            />
            <section className="office">
              <h2>What happens next</h2>
              <p>Save your receipt and verify the request in the matching app. Support must confirm ownership before any account changes. Order, payment and dispute records may need to be retained.</p>
              <p>Never include a password, UPI PIN or one-time code.</p>
              {site.deletionMessage && <p className="published-copy">{site.deletionMessage}</p>}
              <Link href="/contact">Back to Contact Us</Link>
            </section>
          </>
        ) : (
          <>
            <h1>Contact us</h1>
            <section className="contact-deletion" aria-labelledby="account-deletion">
              <h2 id="account-deletion">Delete your account</h2>
              <Link className="button" href={accountDeletionUrl}>Request account deletion</Link>
              <p>Use this form for Qavoo or Qavoo Partner. In either app, open <strong>Settings</strong> from your profile and tap <strong>Request account deletion</strong>.</p>
            </section>
            <p className="lead">
              For orders, payments, or other questions, use the contact form or email{' '}
              <a href={'mailto:' + (site.contactEmail || 'qavooapp@gmail.com')}>{site.contactEmail || 'qavooapp@gmail.com'}</a>.
              {' '}Include your order reference if you have it.
            </p>
            <section className="office" id="office">
              <h2>Office location</h2>
              <p className="published-copy">{site.officeAddress || 'Qavoo’s launch area is Hyderabad, Telangana, India. An office address for visits has yet to be announced.'}</p>
              <a href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(site.officeAddress || 'Hyderabad, Telangana, India')}>
                {site.officeAddress ? 'View office on Maps' : 'View Hyderabad on Maps'}
              </a>
            </section>
          </>
        )}
      </div>
      <EnquiryForm
        path={path}
        deleteAccount={deleteAccount}
        initialTopic={initialTopic}
        action={submitEnquiry.bind(null, path, deleteAccount)}
        submissionId={randomUUID()}
      />
    </div>
  );
}
