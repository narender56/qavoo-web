'use client';

import { useEffect, useRef, useState } from 'react';
import { Field, KitchenFields } from '../../../components/kitchen-fields';
import { applicationStages, changedDetails, documentFileBytes, documentKinds, documentTotalBytes, recoverApplicationDraft,
  rejectionReasons, remedies } from '../../../lib/kitchen-application.mjs';

const format = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const guidance = {
  SUBMITTED: 'We received your details. The team will review your application.',
  UNDER_REVIEW: 'Our team is checking your application.',
  VERIFICATION_PENDING: 'We’re verifying your business details and location.',
  INFORMATION_REQUIRED: 'Check the reviewer’s request, then update your details or add the documents they asked for.',
  APPROVED: 'Sign in to Qavoo Partner to complete your setup. Orders stay paused until you activate and open your kitchen.',
  REJECTED: 'Review the reason below and choose an available next step.',
  APPEAL_PENDING: 'A different reviewer will assess your appeal.',
};

// Requests the onboarding team has not turned into an application yet.
const requestGuidance = {
  RECEIVED: 'Our onboarding team will contact you to complete your application. Keep this reference.',
  WAITING_FSSAI: 'Our onboarding team will contact you about your FSSAI licence before preparing your application.',
  UNDER_REVIEW: 'Our onboarding team is preparing your application.',
  REJECTED: 'This request was closed. Contact Qavoo with this reference if you have questions.',
};

function encode(bytes) {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

async function readDocuments(form) {
  const documents = [];
  let total = 0;
  for (const [kind, title] of Object.entries(documentKinds)) {
    const file = form.get('document-' + kind);
    if (!(file instanceof File) || !file.size) continue;
    const photo = kind.endsWith('_PHOTO');
    if (file.type && !(photo ? /^image\/(jpeg|png)$/ : /^(image\/(jpeg|png)|application\/pdf)$/).test(file.type)) {
      return { error: `${title}: choose a ${photo ? 'JPEG or PNG photo' : 'PDF, JPEG or PNG file'}.` };
    }
    total += file.size;
    if (file.size > documentFileBytes || total > documentTotalBytes) {
      return { error: 'Choose documents up to 512 KB each and 1 MB in total.' };
    }
    documents.push({ requestId: crypto.randomUUID(), kind, title, base64: encode(new Uint8Array(await file.arrayBuffer())) });
  }
  return { documents };
}

function DocumentFields() {
  return <fieldset className="draft-fields">
    <legend>Documents (optional)</legend>
    <p className="form-note">Add any documents the reviewer asked for. Use PDF, JPEG or PNG files up to 512 KB each and 1 MB in total. Photos must be JPEG or PNG.</p>
    {Object.entries(documentKinds).map(([kind, title]) => <label className="field" key={kind}>{title}
      <input type="file" name={'document-' + kind} accept={kind.endsWith('_PHOTO')
        ? '.jpg,.jpeg,.png,image/jpeg,image/png' : '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'} />
    </label>)}
  </fieldset>;
}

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
  const [lookup, setLookup] = useState(null);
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
    setRecord(null); setLookup(null); setChallenge(''); setError(message); setBusy(false);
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

  // Check the reference first. Requests that are not yet an application
  // show their status without a code, which they could never receive.
  async function check(form) {
    const id = form.get('reference').trim();
    const request = ++sequence.current;
    setBusy(true);
    setError('');
    let tracked = false;
    try {
      const response = await fetch('/partner/track/api', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'STATUS', id }),
      });
      const result = await response.json();
      if (sequence.current !== request) return;
      if (!response.ok || !result.status) return setError(result.error || 'Could not check this reference.');
      if (!result.status.tracked) return setLookup({ ...result.status, reference: id });
      tracked = true;
    } catch {
      if (sequence.current === request) setError('Could not reach Qavoo. Check your connection and try again.');
    } finally {
      if (sequence.current === request && !tracked) setBusy(false);
    }
    if (tracked) return send('SEND_CODE', { id, phone: '+91' + form.get('phone') });
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || stale) return;
    const form = new FormData(event.currentTarget);
    if (!record) {
      if (challenge) return send('VERIFY_CODE', { challengeToken: challenge, code: form.get('code') });
      return check(form);
    }
    if (mode === 'APPEAL') return send(mode, { reason: form.get('reason') });
    const { values, error } = changedDetails(record.fields, form);
    if (error) return setError(error);
    const { documents, error: fileError } = await readDocuments(form);
    if (fileError) return setError(fileError);
    const changed = Object.keys(values).length > 0;
    if (!changed && !documents.length) return setError('Change a detail or add a document before resubmitting.');
    send(mode, { ...(changed && { fields: values }), ...(documents.length && { documents }) });
  }

  const fields = draft?.fields || record?.fields;
  const alert = error && <p className="form-errors" role="alert">{error}</p>;
  if (lookup) return <section className="form-card" role="status">
    <div><p className="eyebrow">{applicationStages[lookup.stage] || applicationStages.RECEIVED}</p><h2>{lookup.kitchen}</h2></div>
    <p className="reference">{lookup.reference}</p>
    <p>{requestGuidance[lookup.stage] || requestGuidance.RECEIVED}</p>
    <button className="button button-outline" type="button" onClick={() => clear()}>Check another reference</button>
  </section>;
  if (!record) return <form className="form-card" method="post" onSubmit={submit} autoComplete="off">
    <p className="application-note">Enter your reference and mobile number. If your application is ready to manage, we’ll send a verification code to that number.</p>
    {challenge ? <>
      <h2>Verify your number</h2>
      <p>Enter the six-digit code for your registered mobile number. It expires in five minutes.</p>
      <label className="field">Verification code
        <input required name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"/>
      </label>
    </> : <>
      <p>Use your request or application reference and the mobile number you applied with. Access lasts 15 minutes.</p>
      <label className="field">Application reference<input name="reference" maxLength={100} required/></label>
      <label className="field">Registered mobile number
        <span className="phone-field"><span>+91</span>
          <input required name="phone" type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10}/>
        </span>
      </label>
    </>}
    {alert}
    <button className="button" disabled={busy}>{busy ? 'Checking…' : challenge ? 'Verify and view' : 'Continue'}</button>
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
          <DocumentFields />
          <p>Resubmitting sends your details and any new documents back for verification.</p>
        </>}
        </fieldset>
        {draft && <div className="application-note" role="status">
          <strong>Latest status loaded. Review your draft and choose any documents again before sending.</strong>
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
