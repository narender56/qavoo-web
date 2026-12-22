'use client';

import Link from 'next/link';
import { Fragment, useActionState } from 'react';
import { accountApps, accountDeletionUrl, contactTopics } from '../lib/contact-topics.mjs';
import { kitchenPromises } from '../lib/kitchen-terms.mjs';
import { Field } from './kitchen-fields';
import { SignupOtp, SignupPhone, useSignupOtp } from './signup-otp';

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
  const title = deleteAccount ? 'Account deletion request' : partner ? 'Sign up your kitchen' : 'Send a message';
  const submitLabel = deleteAccount ? 'Submit deletion request' : partner ? 'Sign up' : 'Send message';
  const [state, formAction, pending] = useActionState(action, {
    errors: [],
    values: initialTopic ? { topic: initialTopic } : {},
    submissionId,
    revision: submissionId,
  }, deleteAccount ? accountDeletionUrl : path);
  const otp = useSignupOtp({ enabled: phoneVerification, requestId: state.submissionId, initialPhone: state.values?.phone,
    revision: state.revision, resetKey: state.verificationReset ?? state.submissionId });
  if (partner && state.reference) {
    return (
      <section className="form-card" role="status">
        <h2>Request received</h2>
        <p>Our onboarding team will call you. Keep this reference to check your status in the Qavoo Partner app.</p>
        <p className="reference">{state.reference}</p>
        <p><Link href="/partner/track">How to check your status</Link></p>
      </section>
    );
  }
  const { errors, values } = state;

  return (
    <form id={partner ? "kitchen-application" : undefined} className="form-card" action={formAction} onSubmit={otp.onSubmit}>
      <h2>{otp.open ? 'Enter the OTP' : title}</h2>
      {otp.open && <SignupOtp otp={otp} pending={pending} />}
      <div className="form-step" hidden={otp.open}>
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
      {partner ? <>
        <fieldset className="kp-group">
          <legend>About you</legend>
          <Fragment key={'contact-' + state.revision}>
            <Field values={values} name="name" label="Your name" autoComplete="name" maxLength={100} required />
            <Field values={values} name="email" label="Email address (optional)" type="email" autoComplete="email" maxLength={254} />
            {!phoneVerification && <MobileNumber label="Your mobile number" value={values.phone} />}
          </Fragment>
          {phoneVerification && <SignupPhone otp={otp} disabled={pending || !!otp.busy} />}
        </fieldset>
        <Fragment key={'details-' + state.revision}>
          <fieldset className="kp-group">
            <legend>Your kitchen</legend>
            <Field values={values} name="kitchen" label="Kitchen name" maxLength={100} required />
            <Field values={values} name="locality" label="Area and city" placeholder="Jubilee Hills, Hyderabad" maxLength={120} required />
            <label className="field kp-wide">Do you need help? (optional)
              <select name="helpTopic" defaultValue={values.helpTopic ?? ''}>
                <option value="">No help needed</option>
                <option value="FSSAI">Getting an FSSAI registration or licence</option>
                <option value="OTHER">Something else</option>
              </select>
            </label>
            <label className="field kp-wide">Anything we should know? (optional)
              <textarea name="helpNote" rows={2} maxLength={500} defaultValue={values.helpNote ?? ''}/>
            </label>
          </fieldset>
          <fieldset className="kp-group">
            <legend>Kitchen rules</legend>
            <p>Read the <Link href="/partner/kitchen-terms" target="_blank">kitchen terms and food safety rules</Link> first, then tick each one.</p>
            {Object.entries(kitchenPromises).map(([name, promise]) => <label className="consent" key={name}>
              <input name={name} type="checkbox" value="yes" defaultChecked={values[name] === 'yes'} required />
              <span>{promise}</span>
            </label>)}
            <label className="consent">
              <input name="consent" type="checkbox" value="yes" defaultChecked={values.consent === 'yes'} required />
              <span>I accept the kitchen terms, and Qavoo can contact me about joining. <Link href="/privacy">Read the privacy notice</Link>.</span>
            </label>
          </fieldset>
        </Fragment>
      </> : <>
      <Fragment key={'contact-' + state.revision}>
        <Field values={values} name="name" label="Full name" autoComplete="name" maxLength={100} required />
        <Field values={values} name="email" label={deleteAccount ? 'Email for follow-up' : 'Email address'} type="email" autoComplete="email" maxLength={254} required />
        {deleteAccount && <MobileNumber label="Mobile number used to sign in" value={values.phone} />}
      </Fragment>
      <Fragment key={'details-' + state.revision}>
        {deleteAccount ? (
          <label className="field">
            Which app is this account for?
            <select name="app" defaultValue={values.app ?? ''} required>
              <option value="">Choose an app</option>
              {accountApps.map((app) => <option key={app}>{app}</option>)}
            </select>
          </label>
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
            {deleteAccount ? 'I want to request deletion of this account and its associated personal data.'
              : 'I agree that Qavoo can use these details to respond.'}{' '}
            <Link href="/privacy">Read the privacy notice</Link>.
          </span>
        </label>
      </Fragment>
      </>}
      {otp.error && !otp.open && <p className="form-errors" role="alert">{otp.error}</p>}
      <button className="button" type="submit" disabled={pending || !!otp.busy}>
        {otp.busy ? 'Sending OTP…' : pending ? 'Sending…' : submitLabel}
      </button>
      </div>
    </form>
  );
}
