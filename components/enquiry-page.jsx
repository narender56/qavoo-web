import { randomUUID } from 'node:crypto';
import Image from 'next/image';
import Link from 'next/link';
import { submitEnquiry } from '../app/actions';
import { openSubmissions, submissionIdPattern } from '../lib/submissions.mjs';
import { EnquiryForm } from './enquiry-form';
import { Intro } from './intro';

function hasReceipt(path, reference) {
  if (typeof reference !== 'string' || !submissionIdPattern.test(reference)) return false;
  const store = openSubmissions();
  try {
    return store.has(path, reference);
  } finally {
    store.close();
  }
}

export function EnquiryPage({ path, reference }) {
  const partner = path === '/partner';
  if (hasReceipt(path, reference)) {
    return (
      <div className="wrap readable content-block">
        <h1>{partner ? 'Application received' : 'Message received'}</h1>
        <p className="lead">Thanks for getting in touch. Keep this reference for any follow-up.</p>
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
              lead="Tell us about your kitchen and the food you’d like to serve. We’ll use the details to follow up about your application."
            />
            <Image className="form-photo" src="/assets/kitchen.jpg" alt="A home-cooked meal being prepared" width={504} height={504} unoptimized />
          </>
        ) : (
          <>
            <Intro
              kicker="Contact Qavoo"
              title="How can we help?"
              lead="Tell us about an order, a payment or a question about Qavoo. If it’s about an order, include the order reference if you have it."
            />
            <section className="office" id="office">
              <h2>Office location</h2>
              <p>Qavoo’s launch area is Hyderabad, Telangana, India. An office address for visits has yet to be announced.</p>
              <a href="https://www.google.com/maps/search/?api=1&query=Hyderabad%2C%20Telangana%2C%20India">View Hyderabad on Maps</a>
            </section>
          </>
        )}
      </div>
      <EnquiryForm path={path} action={submitEnquiry.bind(null, path)} submissionId={randomUUID()} />
    </div>
  );
}
