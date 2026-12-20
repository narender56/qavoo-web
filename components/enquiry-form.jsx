'use client';

import Link from 'next/link';
import { Fragment, useActionState, useState } from 'react';
import { accountApps, accountDeletionUrl, contactTopics } from '../lib/contact-topics.mjs';
import { Field } from './kitchen-fields';
import { PartnerPhoneVerification } from './partner-phone-verification';

function MobileNumber({ label, value, required = true }) {
  return (
    <label className="field">
      {label}
      <span className="phone-field">
        <span aria-hidden="true">+91</span>
        <input
          name="phone"
          type="tel"
          aria-label={`${label}, 10 digits after +91`}
          inputMode="numeric"
          pattern="[6-9][0-9]{9}"
          maxLength={10}
          autoComplete="tel-national"
          defaultValue={value ?? ''}
          required={required}
        />
      </span>
    </label>
  );
}

export function EnquiryForm({ path, action, submissionId, deleteAccount, initialTopic, phoneVerification = false }) {
  const partner = path === '/partner';
  const title = deleteAccount ? 'Account deletion request' : partner ? 'Request onboarding' : 'Send a message';
  const submitLabel = deleteAccount ? 'Submit deletion request' : partner ? 'Send request' : 'Send message';
  const [state, formAction, pending] = useActionState(action, {
    errors: [],
    values: initialTopic ? { topic: initialTopic } : {},
    submissionId,
    revision: submissionId,
  }, deleteAccount ? accountDeletionUrl : path);
  const [verified, setVerified] = useState(null);
  const verificationKey = state.verificationReset ?? state.submissionId;
  if (partner && state.reference) {
    return (
      <section className="form-card" role="status">
        <h2>Request received</h2>
        <p>Our onboarding team will contact you. Keep this reference for follow-up.</p>
        <p className="reference">{state.reference}</p>
      </section>
    );
  }
  const { errors, values } = state;

  return (
    <form id={partner ? "kitchen-application" : undefined} className="form-card" action={formAction}>
      <h2>{title}</h2>
      {partner && <div className="partner-links">
        <a href="#partner-pricing">View pricing</a>
        <Link href="/partner/track">Track an existing application</Link>
      </div>}
      <p className="form-note">All fields are required unless marked optional.</p>
      {errors.length > 0 && (
        <div className="form-errors" role="alert">
          <p>Please check your submission.</p>
          <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>
      )}
      <input type="hidden" name="submissionId" value={state.submissionId} />
      <div hidden>
        <label>Leave blank<input name="companyWebsite" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <Fragment key={'contact-' + state.revision}>
        <Field values={values} name="name" label={partner ? "Your name" : "Full name"} autoComplete="name" maxLength={100} required />
        <Field values={values} name="email" label={deleteAccount ? 'Email for follow-up' : partner ? 'Email address (optional)' : 'Email address'} type="email" autoComplete="email" maxLength={254} required={!partner} />
        {((partner && !phoneVerification) || deleteAccount) && (
          <MobileNumber label={deleteAccount ? 'Mobile number used to sign in' : 'Indian mobile number'} value={values.phone} />
        )}
      </Fragment>
      {partner && phoneVerification && <PartnerPhoneVerification
        key={'phone-' + verificationKey}
        requestId={state.submissionId}
        value={values.phone}
        disabled={pending}
        onVerified={(proof, changedNumber) => {
          setVerified(proof ? verificationKey : null);
          if (changedNumber) {
            const consent = document.getElementById('kitchen-application')?.elements.namedItem('consent');
            if (consent) consent.checked = false;
          }
        }}
      />}
      <Fragment key={'details-' + state.revision}>
        {deleteAccount ? (
          <label className="field">
            Which app is this account for?
            <select name="app" defaultValue={values.app ?? ''} required>
              <option value="">Choose an app</option>
              {accountApps.map((app) => <option key={app}>{app}</option>)}
            </select>
          </label>
        ) : partner ? (
          <>
            <Field values={values} name="kitchen" label="Kitchen name" maxLength={100} required />
            <Field values={values} name="locality" label="Area and city" placeholder="Jubilee Hills, Hyderabad" maxLength={120} required />
            <label className="field">Onboarding help (optional)
              <select name="helpTopic" defaultValue={values.helpTopic ?? ''}>
                <option value="">No help needed</option>
                <option value="FSSAI">FSSAI registration or licensing</option>
                <option value="OTHER">Other setup help</option>
              </select>
            </label>
            <label className="field">Additional details (optional)
              <textarea name="helpNote" rows={2} maxLength={500} defaultValue={values.helpNote ?? ''}/>
            </label>
          </>
        ) : (
          <>
            <label className="field">
              What is it about?
              <select name="topic" defaultValue={values.topic ?? ''} required>
                <option value="">Choose a topic</option>
                {contactTopics.map((topic) => <option key={topic}>{topic}</option>)}
              </select>
            </label>
            <label className="field">Which app? (optional)
              <select name="app" defaultValue={values.app ?? ''}>
                <option value="">Choose an app</option>
                {accountApps.map(app => <option key={app}>{app}</option>)}
              </select>
            </label>
            <MobileNumber label="Registered mobile number (optional)" value={values.phone} required={false}/>
            <p className="form-note">To claim this case later, choose your app and enter the number you use to sign in. We verify ownership in the app.</p>
            <label className="field">
              Message
              <textarea name="message" rows={5} minLength={10} maxLength={1600} defaultValue={values.message ?? ''} required />
            </label>
          </>
        )}
        <label className="consent">
          <input name="consent" type="checkbox" value="yes" defaultChecked={values.consent === 'yes'} required />
          <span>
            {deleteAccount ? 'I want to request deletion of this account and its associated personal data.' : partner
              ? 'I agree that Qavoo can contact me about kitchen onboarding.'
              : 'I agree that Qavoo can use these details to respond.'}{' '}
            <Link href="/privacy">Read the privacy notice</Link>.
          </span>
        </label>
      </Fragment>
      <button className="button" type="submit" disabled={pending || (phoneVerification && verified !== verificationKey)}>
        {pending ? 'Sending…' : submitLabel}
      </button>
    </form>
  );
}
