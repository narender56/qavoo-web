'use client';

import Link from 'next/link';
import { Fragment, useActionState } from 'react';
import { accountApps, accountDeletionUrl, contactTopics } from '../lib/contact-topics.mjs';

function Field({ label, name, values, ...inputProps }) {
  return (
    <label className="field">
      {label}
      <input name={name} defaultValue={values[name] ?? ''} {...inputProps} />
    </label>
  );
}

function MobileNumber({ label, value }) {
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
          required
        />
      </span>
    </label>
  );
}

export function EnquiryForm({ path, action, submissionId, deleteAccount, initialTopic }) {
  const partner = path === '/partner';
  const title = deleteAccount ? 'Account deletion request' : partner ? 'Kitchen partner application' : 'Send a message';
  const submitLabel = deleteAccount ? 'Submit deletion request' : partner ? 'Send application' : 'Send message';
  const [state, formAction, pending] = useActionState(action, {
    errors: [],
    values: initialTopic ? { topic: initialTopic } : {},
    submissionId,
    revision: submissionId,
  }, deleteAccount ? accountDeletionUrl : path);
  if (partner && state.reference) {
    return (
      <section className="form-card" role="status">
        <h2>Application received</h2>
        <p>Pending review. We’ll check your details and confirm your kitchen location. You can sign in to Qavoo Partner with this mobile number after approval.</p>
        <p>Keep this reference for follow-up.</p>
        <p className="reference">{state.reference}</p>
        <Link className="button" href="/">Back to Qavoo</Link>
      </section>
    );
  }
  const { errors, values } = state;

  return (
    <form className="form-card" action={formAction}>
      <h2>{title}</h2>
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
      <Fragment key={state.revision}>
        <Field values={values} name="name" label="Full name" autoComplete="name" maxLength={100} required />
        <Field values={values} name="email" label={deleteAccount ? 'Email for follow-up' : 'Email address'} type="email" autoComplete="email" maxLength={254} required />
        {(partner || deleteAccount) && (
          <MobileNumber label={deleteAccount ? 'Mobile number used to sign in' : 'Indian mobile number'} value={values.phone} />
        )}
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
            <Field values={values} name="locality" label="Locality and city" placeholder="Jubilee Hills, Hyderabad" maxLength={120} required />
            <Field values={values} name="cuisine" label="What do you cook?" maxLength={120} required />
            <label className="field">
              Full kitchen address
              <textarea name="address" rows={3} required maxLength={500} defaultValue={values.address ?? ''} placeholder="Building, street, city and PIN code" />
            </label>
            <Field values={values} name="mapLink" label="Google Maps link (optional)" type="url" maxLength={500} placeholder="https://maps.app.goo.gl/…" />
            <Field values={values} name="fssai" label="FSSAI number (optional)" inputMode="numeric" pattern="[0-9]{14}" maxLength={14} placeholder="14 digits" />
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
            <label className="field">
              Message
              <textarea name="message" rows={5} maxLength={1600} defaultValue={values.message ?? ''} required />
            </label>
          </>
        )}
        <label className="consent">
          <input name="consent" type="checkbox" value="yes" defaultChecked={values.consent === 'yes'} required />
          <span>
            {deleteAccount ? 'I want to request deletion of this account and its associated personal data.' : partner
              ? 'I agree to verification of my application and publication of my approved kitchen address for customers.'
              : 'I agree that Qavoo can use these details to respond.'}{' '}
            <Link href="/privacy">Read the privacy notice</Link>.
          </span>
        </label>
      </Fragment>
      <button className="button" type="submit" disabled={pending}>
        {pending ? 'Sending…' : submitLabel}
      </button>
    </form>
  );
}
