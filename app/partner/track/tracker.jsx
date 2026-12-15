'use client';

import { useEffect, useRef, useState } from 'react';
import { Field, KitchenFields } from '../../../components/kitchen-fields';
import { applicationStages, changedDetails, recoverApplicationDraft, rejectionReasons, remedies } from '../../../lib/kitchen-application.mjs';

const format = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const guidance = {
  SUBMITTED: 'We received your details. The team will review your application.',
  UNDER_REVIEW: 'Our team is checking your application.',
  VERIFICATION_PENDING: 'We’re verifying your business details and location.',
  INFORMATION_REQUIRED: 'Check the reviewer’s request and send the updated information.',
  APPROVED: 'Sign in to Qavoo Partner to complete your setup. Orders stay paused until you activate and open your kitchen.',
  REJECTED: 'Review the reason below and choose an available next step.',
  APPEAL_PENDING: 'A different reviewer will assess your appeal.',
};

function History({ record }) {
  return <section className="form-card">
    <h2>Application history</h2>
    <ol>{record.history.map(({ stage, at, message }, i) => <li key={i}>
      <strong>{applicationStages[stage]}</strong>
      <time dateTime={at}>{format.format(new Date(at))} IST</time>
      {message && <p>{message}</p>}
    </li>)}</ol>
  </section>;
}

const fieldLabels = {
  name: 'Full name', email: 'Email', kitchen: 'Kitchen name', locality: 'Locality and city',
  cuisine: 'Cuisine', address: 'Address', mapLink: 'Map link', fssai: 'FSSAI number',
  businessType: 'Business type', taxStatus: 'GST registration', latitude: 'Latitude', longitude: 'Longitude',
};
const expired = 'Session ended. Verify your number again.';

export function Tracker() {
  const [challenge, setChallenge] = useState('');
  const [record, setRecord] = useState(null);
  const [mode, setMode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [stale, setStale] = useState(false);
  const [draft, setDraft] = useState(null);
  const sequence = useRef(0);
  const deadline = useRef(0);
  const id = record?.id;

  function resetEditor() {
    setMode(''); setStale(false); setDraft(null); setError('');
  }

  function clear(message = '') {
    sequence.current++;
    deadline.current = 0;
    resetEditor();
    setRecord(null); setChallenge(''); setError(message); setBusy(false);
  }

  useEffect(() => {
    if (!id) return;
    const check = () => { if (Date.now() >= deadline.current) clear(expired); };
    const timeout = setTimeout(check, Math.max(0, deadline.current - Date.now()));
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [id]);

  async function send(action, values = {}, pendingDraft) {
    if (action === 'LOGOUT') clear();
    else if (record && Date.now() >= deadline.current) return clear(expired);
    const request = ++sequence.current;
    const started = Date.now();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/partner/track/api', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id, version: record?.version, ...values }),
      });
      const result = await response.json();
      if (sequence.current !== request || action === 'LOGOUT') return;
      if (record && Date.now() >= deadline.current) return clear(expired);
      if (!response.ok) {
        if (record && [401,403].includes(response.status)) return clear(result.error);
        if (mode && response.status === 409) setStale(true);
        return setError(result.error || 'Could not load this application.');
      }
      if (result.challengeToken) return setChallenge(result.challengeToken);
      if (action === 'VERIFY_CODE') {
        deadline.current = started + 900000;
        if (Date.now() >= deadline.current) return clear(expired);
      }
      setRecord(result.case);
      setChallenge('');
      if (!pendingDraft) return resetEditor();
      const recovered = recoverApplicationDraft(record, result.case, mode, pendingDraft);
      if (!recovered) {
        resetEditor();
        return setError('The status changed and this action is no longer available. Review the latest status above.');
      }
      setStale(false);
      setDraft(recovered);
    } catch {
      if (sequence.current !== request) return;
      if (record && Date.now() >= deadline.current) return clear(expired);
      setError('Could not reach Qavoo. Check your connection and try again.');
    } finally {
      if (sequence.current === request) setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (busy || stale) return;
    const form = new FormData(event.currentTarget);
    if (!record) {
      if (challenge) return send('VERIFY_CODE', { challengeToken: challenge, code: form.get('code') });
      return send('SEND_CODE', { id: form.get('reference').trim(), phone: '+91' + form.get('phone') });
    }
    if (mode === 'APPEAL') return send(mode, { reason: form.get('reason') });
    const { values, error } = changedDetails(record.fields, form);
    if (error || !Object.keys(values).length) return setError(error || 'Make a change before resubmitting.');
    send(mode, { fields: values });
  }

  const fields = draft?.fields || record?.fields;
  const alert = error && <p className="form-errors" role="alert">{error}</p>;
  if (!record) return <form className="form-card" method="post" onSubmit={submit} autoComplete="off">
    <p className="application-note">Local testing only. Use the configured test number and code. No SMS is sent.</p>
    {challenge ? <>
      <h2>Verify your number</h2>
      <p>Enter the six-digit code for your registered mobile number. It expires in five minutes.</p>
      <label className="field">Verification code
        <input required name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"/>
      </label>
    </> : <>
      <p>Use your application reference and the mobile number you applied with. Access lasts 15 minutes.</p>
      <label className="field">Application reference<input name="reference" maxLength={100} required/></label>
      <label className="field">Registered mobile number
        <span className="phone-field"><span>+91</span>
          <input required name="phone" type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10}/>
        </span>
      </label>
    </>}
    {alert}
    <button className="button" disabled={busy}>{busy ? 'Checking…' : challenge ? 'Verify and view' : 'Request code'}</button>
    {challenge && <button className="button button-outline" disabled={busy} type="button" onClick={() => clear()}>Start again</button>}
  </form>;

  return <>
    <section className="form-card">
      <div><p className="eyebrow">{applicationStages[record.stage]}</p><h2>{record.fields.kitchen}</h2></div>
      <p className="reference">{record.id}</p>
      <p>{guidance[record.stage]}</p>
      {(record.reasonCode || record.message) && <div className="application-note">
        <strong>{rejectionReasons[record.reasonCode] || 'Reviewer message'}</strong>
        <p>{record.message}</p>
      </div>}
      {!mode && <div className="tracking-actions">
        {Object.entries({ CORRECT: record.canCorrect, REAPPLY: record.canReapply, APPEAL: record.canAppeal }).map(([key, enabled]) =>
          enabled && <button className="button" disabled={busy} key={key} onClick={() => { setError(''); setMode(key); }}>{remedies[key]}</button>)}
        <button className="button button-outline" disabled={busy} onClick={() => send('VIEW')}>Refresh status</button>
      </div>}
      {mode && <form key={record.version} className="application-fields" method="post" onSubmit={submit}>
        <h2>{remedies[mode]}</h2>
        <fieldset className="draft-fields" disabled={busy}>
        {mode === 'APPEAL' ? <label className="field">What should the independent reviewer reconsider?
          <textarea name="reason" defaultValue={draft?.reason} required rows={4} minLength={10} maxLength={300} placeholder="10–300 characters. Leave out passwords, codes and bank details."/>
        </label> : <>
          <Field values={fields} name="name" label="Full name" maxLength={100} required />
          <Field values={fields} name="email" label="Email address" type="email" maxLength={254} required />
          <KitchenFields values={fields} correction />
          <p>Resubmitting sends your details back for verification.</p>
        </>}
        </fieldset>
        {draft && <div className="application-note" role="status">
          <strong>Latest status loaded. Review your draft before sending.</strong>
          {draft.conflicts?.map(({key,latest,draft}) => <p key={key}>
            {fieldLabels[key]} changed elsewhere. Current value · {latest || 'Blank'}<br/>
            Your draft · {draft || 'Blank'}
          </p>)}
          {!!draft.conflicts?.length && <label className="consent"><input type="checkbox" required/>
            I checked the differences and want to submit the details in this form.
          </label>}
        </div>}
        {alert}
        {stale ? <button className="button" type="button" disabled={busy}
          onClick={event => send('VIEW', {}, new FormData(event.currentTarget.form))}>
          {busy ? 'Refreshing…' : 'Refresh and keep draft'}
        </button> : <button className="button" disabled={busy}>{busy ? 'Sending…' : mode === 'APPEAL' ? 'Submit appeal' : 'Resubmit application'}</button>}
        <button type="button" className="button button-outline" disabled={busy} onClick={resetEditor}>Cancel</button>
      </form>}
      {!mode && alert}
      <button type="button" className="button button-outline" onClick={() => send('LOGOUT')}>End session</button>
    </section>
    <History record={record}/>
  </>;
}
