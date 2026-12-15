import { randomUUID } from 'node:crypto';
import Image from 'next/image';
import Link from 'next/link';
import { submitEnquiry } from '../app/actions';
import { openSubmissions, submissionIdPattern } from '../lib/submissions.mjs';
import { accountDeletionUrl } from '../lib/contact-topics.mjs';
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

export function EnquiryPage({ path, reference, deleteAccount = false, initialTopic }) {
  const partner = path === '/partner';
  const receipt = !partner && getReceipt(path, reference);
  if (receipt) {
    return (
      <div className="wrap readable content-block">
        <h1>{receipt.deleteAccount ? 'Account deletion request received' : 'Message received'}</h1>
        <p className="lead">
          {receipt.deleteAccount
            ? 'Your account remains active while we verify the request. Keep this reference for follow-up.'
            : 'Thanks for getting in touch. Keep this reference for any follow-up.'}
        </p>
        <p className="reference">{reference}</p>
        <Link className="button" href="/">Back to Qavoo</Link>
      </div>
    );
  }

  return (
    <div className="wrap form-layout">
      <div className="form-intro">
        {partner ? (
          <>
            <Intro
              kicker="Kitchen partners"
              title={<>Cook for your <em>neighbourhood.</em></>}
              lead="Tell us about your kitchen and the food you’d like to serve. We’ll verify your phone number and location before you can sign in to Qavoo Partner. After approval, request any address changes through the app."
            />
            <Image className="form-photo" src="/assets/kitchen.jpg" alt="A home-cooked meal being prepared" width={504} height={504} unoptimized />
          </>
        ) : deleteAccount ? (
          <>
            <Intro
              kicker="Contact Qavoo"
              title="Delete your Qavoo account"
              lead="Use this form to request deletion of your account and its associated personal data."
            />
            <section className="office">
              <h2>What happens next</h2>
              <p>We’ll follow up to verify ownership before processing your request. Some information may be retained when required by law.</p>
              <p>Never include a password, UPI PIN or one-time code.</p>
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
              <a href="mailto:qavooapp@gmail.com">qavooapp@gmail.com</a>.
              {' '}Include your order reference if you have it.
            </p>
            <section className="office" id="office">
              <h2>Office location</h2>
              <p>Qavoo’s launch area is Hyderabad, Telangana, India. An office address for visits has yet to be announced.</p>
              <a href="https://www.google.com/maps/search/?api=1&query=Hyderabad%2C%20Telangana%2C%20India">View Hyderabad on Maps</a>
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
