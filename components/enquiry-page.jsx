import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { submitEnquiry } from '../app/actions';
import { customerEmail, partnerEmail } from '../lib/contact-emails.mjs';
import { openSubmissions, submissionIdPattern } from '../lib/submissions.mjs';
import { EnquiryForm } from './enquiry-form';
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

export function EnquiryPage({ path, reference, site = {}, deleteAccount = false, initialTopic }) {
  const receipt = getReceipt(path, reference);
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
            <p className="lead">
              For orders, payments, or other questions, use the contact form or email us.
              Include your order reference if you have it.
            </p>
            <section className="office" id="email">
              <h2>Email</h2>
              <p>Customers: <a href={'mailto:' + customerEmail(site)}>{customerEmail(site)}</a></p>
              <p>Kitchens and restaurants: <a href={'mailto:' + partnerEmail}>{partnerEmail}</a></p>
            </section>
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
