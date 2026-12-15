'use client';

import Link from 'next/link';
import { Fragment, useActionState, useEffect, useRef, useState } from 'react';
import { accountApps, accountDeletionUrl, contactTopics } from '../lib/contact-topics.mjs';

import { Field, KitchenFields } from './kitchen-fields';
import { draftKey, draftValues } from '../lib/kitchen-application.mjs';

function Draft({ form, pending }) {
  const [available, setAvailable] = useState(false);
  const [message, setMessage] = useState('');
  function read() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey));
      if (draft?.until > Date.now()) return draftValues(draft.values);
      sessionStorage.removeItem(draftKey);
    } catch { setMessage('Drafts unavailable in this browser.'); }
  }
  useEffect(() => { setAvailable(!!read()); }, []);
  function save() {
    const values = draftValues(Object.fromEntries(new FormData(form.current)));
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ until: Date.now() + 1800000, values }));
      setAvailable(true);
      setMessage('Draft saved in this tab for 30 minutes.');
    } catch { setMessage('Could not save your draft.'); }
  }
  function restore() {
    const values = read();
    if (!values) {
      setAvailable(false);
      return setMessage('This draft expired.');
    }
    for (const [key, value] of Object.entries(values)) form.current.elements.namedItem(key).value = value;
    form.current.elements.namedItem('consent').checked = false;
    form.current.elements.namedItem('fssai').value = '';
    setMessage('Draft restored. Check the details and add your FSSAI number if applicable.');
  }
  function discard() {
    try {
      sessionStorage.removeItem(draftKey);
      setAvailable(false);
      setMessage('Saved draft removed. Your form is unchanged.');
    } catch { setMessage('Could not remove the draft.'); }
  }
  return <div className="application-draft">
    <p>Save contact and kitchen details in this tab for 30 minutes on a private device. Your licence number and consent stay out of the draft.</p>
    <div><button type="button" disabled={pending} onClick={save}>{available ? 'Update draft' : 'Save draft'}</button>
      {available && <><button type="button" disabled={pending} onClick={restore}>Restore draft</button>
        <button type="button" disabled={pending} onClick={discard}>Discard draft</button></>}
    </div>
    <span role="status">{message}</span>
  </div>;
}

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
  const form = useRef(null);
  useEffect(() => {
    if (partner && state.reference) {
      try { sessionStorage.removeItem(draftKey); } catch { /* Storage is disabled. */ }
    }
  }, [partner, state.reference]);
  if (partner && state.reference) {
    return (
      <section className="form-card" role="status">
        <h2>Application received</h2>
        <p>Verify your number to see the current status. You can sign in to Qavoo Partner with this mobile number after approval.</p>
        <p>Keep this reference for follow-up.</p>
        <p className="reference">{state.reference}</p>
        <Link className="button" href="/partner/track">Track application</Link>
      </section>
    );
  }
  const { errors, values } = state;

  return (
    <form ref={form} id={partner ? "kitchen-application" : undefined} className="form-card" action={formAction}>
      <h2>{title}</h2>
      {partner && <Link href="/partner/track">Already applied? Track your application →</Link>}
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
          <KitchenFields values={values} />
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
              ? 'I agree to verification of my application and publication of my approved kitchen address for customers.'
              : 'I agree that Qavoo can use these details to respond.'}{' '}
            <Link href="/privacy">Read the privacy notice</Link>.
          </span>
        </label>
      </Fragment>
      {partner && <Draft form={form} pending={pending}/>}
      <button className="button" type="submit" disabled={pending}>
        {pending ? 'Sending…' : submitLabel}
      </button>
    </form>
  );
}
