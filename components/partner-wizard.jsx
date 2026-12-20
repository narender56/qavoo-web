'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { businessTypes, draftValues, taxStatuses } from '../lib/kitchen-application.mjs';
import {
  acceptsPdf, consentVersion, documentKinds, documentProblem, helpTopics, maxDocuments, payoutMethods, wizardDraftKey,
} from '../lib/partner-wizard.mjs';
import { KitchenMapPicker } from './kitchen-map-picker';
import './partner-wizard.css';

const steps = ['Location','Owner & kitchen','Payout','Documents and help','Review and submit'];
const draftLifetime = 30 * 60 * 1000;
const initialDetails = {name:'',email:'',phone:'',kitchen:'',businessType:'',taxStatus:'',locality:'',cuisine:'',address:'',fssai:'',
  payoutMethod:'',helpTopic:'',helpNote:''};

function TermsLinks() {
  return <ul className="apply-terms">
    <li><Link href="/partner/payment-terms#commission" target="_blank" rel="noopener">Commission and payment terms</Link></li>
    <li><Link href="/terms" target="_blank" rel="noopener">Terms and conditions</Link></li>
    <li><Link href="/privacy/partner" target="_blank" rel="noopener">Partner privacy notice</Link></li>
  </ul>;
}

function Details({ values, update }) {
  const field = (name,label,props) => <label className="field">{label}
    <input name={name} value={values[name]} onChange={event => update(name,event.target.value)} required {...props}/>
  </label>;
  return <div className="apply-fields">
    {field('name','Owner’s full name',{maxLength:100,autoComplete:'name'})}
    {field('email','Receipt email',{type:'email',maxLength:254,autoComplete:'email'})}
    <label className="field">Indian mobile number
      <span className="phone-field"><span aria-hidden="true">+91</span>
        <input name="phone" aria-label="Indian mobile number, 10 digits after +91" type="tel" inputMode="numeric" autoComplete="tel-national"
          pattern="[6-9][0-9]{9}" maxLength={10} value={values.phone} required onChange={event => update('phone',event.target.value)}/>
      </span>
    </label>
    {field('kitchen','Kitchen name',{maxLength:100,autoComplete:'organization'})}
    <label className="field">Business type<select required value={values.businessType} onChange={event => update('businessType',event.target.value)}>
      <option value="">Choose a business type</option>
      {Object.entries(businessTypes).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <label className="field">GST registration<select required value={values.taxStatus} onChange={event => update('taxStatus',event.target.value)}>
      <option value="">Choose your status</option>
      {Object.entries(taxStatuses).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    {field('cuisine','What do you cook?',{maxLength:120})}
  </div>;
}

function Documents({ values, update, attachments, add, remove }) {
  const [kind,setKind] = useState('OWNER_DOCUMENT');
  const [error,setError] = useState('');
  return <>
    <label className="field">FSSAI number (optional)
      <input inputMode="numeric" pattern="[0-9]{14}" maxLength={14} placeholder="14 digits" value={values.fssai}
        onChange={event => update('fssai',event.target.value)}/>
    </label>
    <p className="apply-muted"><a href="https://foscos.fssai.gov.in/" target="_blank" rel="noopener noreferrer">Need help with FSSAI?</a></p>
    <label className="field">Request help (optional)<select value={values.helpTopic} onChange={event => {
      update('helpTopic',event.target.value);
      if (!event.target.value) update('helpNote','');
    }}>
      <option value="">No help needed</option>
      {Object.entries(helpTopics).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    {values.helpTopic && <label className="field">What do you need help with? (optional)
      <textarea rows={2} maxLength={500} value={values.helpNote} onChange={event => update('helpNote',event.target.value)}/>
    </label>}
    <div className="apply-uploads">
      <div><h3>Sample documents and photos (optional)</h3>
        <p>Use sample files for local testing. Select up to four files, 512 KB each and 1 MB total. Files upload when you submit.</p>
      </div>
      <label className="field">Document type<select value={kind} onChange={event => {setKind(event.target.value);setError('');}}>
        {Object.entries(documentKinds).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field">Select a sample file
        <input type="file" accept={acceptsPdf(kind) ? '.pdf,.jpg,.jpeg,.png' : '.jpg,.jpeg,.png'}
          disabled={attachments.length >= maxDocuments} onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            const failure = documentProblem(kind,file,attachments.map(item => item.file));
            setError(failure);
            if (!failure) add({kind,file,requestId:crypto.randomUUID()});
          }}/>
      </label>
      {error && <p className="form-errors" role="alert">{error}</p>}
      {attachments.length > 0 && <ul className="apply-files" aria-label="Selected for upload">
        {attachments.map(({kind,file,requestId}) => <li key={requestId}>
          <span><strong>{documentKinds[kind]}</strong><small>{file.name} · Selected for upload</small></span>
          <button type="button" className="apply-text-button" onClick={() => {remove(requestId);setError('');}}
            aria-label={`Remove ${file.name}`}>Remove</button>
        </li>)}
      </ul>}
    </div>
  </>;
}

function Review({ values, pin, attachments, consent, setConsent, go, locked }) {
  const sections = [
    [0,[[values.address,values.locality].filter(Boolean).join(' · '),pin ? 'Map location confirmed' : 'Manual address for verification']],
    [1,[`${values.name} · ${values.kitchen}`,values.email,`+91 ${values.phone}`,
      `${businessTypes[values.businessType]} · ${values.cuisine}`,`GST registration · ${taxStatuses[values.taxStatus]}`]],
    [2,[payoutMethods[values.payoutMethod]]],
    [3,[values.fssai ? 'FSSAI number ending ' + values.fssai.slice(-4) : 'FSSAI number omitted',
      ...(attachments.length ? attachments.map(({kind,file}) => `${documentKinds[kind]} · ${file.name} · Selected for upload`) : ['No files selected']),
      ...(values.helpTopic ? ['Help requested · ' + helpTopics[values.helpTopic]] : [])]],
  ];
  return <>
    <div className="apply-review">
      {sections.map(([index,lines]) => <section key={index}>
        <div><h3>{steps[index]}</h3><button type="button" className="apply-text-button" aria-label={`Edit ${steps[index]}`}
          disabled={locked} onClick={() => go(index)}>Edit</button></div>
        {lines.map((text,index) => <p key={index}>{text}</p>)}
      </section>)}
    </div>
    <TermsLinks />
    <label className="consent">
      <input type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} disabled={locked}/>
      <span>I confirm these details are accurate and agree that Qavoo may review my details and selected files, contact me about my application, and publish the kitchen address after approval.</span>
    </label>
  </>;
}

export function PartnerWizard({ submissionId, mapsKey, commission }) {
  const [step,setStep] = useState(0);
  const [values,setValues] = useState(initialDetails);
  const [mode,setMode] = useState(mapsKey ? 'PIN' : 'MANUAL');
  const [pin,setPin] = useState(null);
  const [attachments,setAttachments] = useState([]);
  const [consent,setConsent] = useState(false);
  const [errors,setErrors] = useState([]);
  const [pending,setPending] = useState(false);
  const [uncertain,setUncertain] = useState(false);
  const [receipt,setReceipt] = useState(null);
  const [copyMessage,setCopyMessage] = useState('');
  const [draft,setDraft] = useState(null);
  const [draftMessage,setDraftMessage] = useState('');
  const heading = useRef(null);
  const problem = useRef(null);
  const draftDialog = useRef(null);
  const requestId = useRef(submissionId);
  const inFlight = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(wizardDraftKey) || 'null');
      if (saved?.fields && Date.now() - saved.savedAt < draftLifetime) setDraft(saved);
      else sessionStorage.removeItem(wizardDraftKey);
    } catch { /* Optional storage. */ }
  },[]);

  function showErrors(messages) {
    setErrors(messages);
    requestAnimationFrame(() => problem.current?.focus());
  }

  function go(next) {
    setStep(next);
    setErrors([]);
    requestAnimationFrame(() => heading.current?.focus());
  }

  function update(name,value) {
    setValues(previous => ({...previous,[name]:value}));
    setConsent(false);
  }

  function localDraft(action) {
    try {
      if (action === 'save') {
        const saved = {fields:draftValues(values),savedAt:Date.now()};
        sessionStorage.setItem(wizardDraftKey,JSON.stringify(saved));
        setDraft(saved);
        setDraftMessage('Draft saved in this tab for 30 minutes.');
      } else if (action === 'restore' && draft) {
        if (Date.now() - draft.savedAt >= draftLifetime) {
          sessionStorage.removeItem(wizardDraftKey);
          setDraft(null);
          setDraftMessage('This draft expired. You can continue with the current form.');
          return;
        }
        setValues({...initialDetails,...draftValues(draft.fields)});
        setPin(null);
        setMode(mapsKey ? 'PIN' : 'MANUAL');
        setAttachments([]);
        setConsent(false);
        draftDialog.current?.close();
        go(0);
        setDraftMessage('Draft restored. Check the location and select any files again.');
      } else if (action === 'clear') {
        sessionStorage.removeItem(wizardDraftKey);
        setDraft(null);
        setDraftMessage('Saved draft removed.');
      }
    } catch { setDraftMessage('Draft storage is unavailable in this tab.'); }
  }

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    if (step === 0 && mode === 'PIN' && !pin) return showErrors(['Confirm the selected kitchen location, or enter the address manually.']);
    if (step < steps.length - 1) return go(step+1);
    if (!consent) return showErrors(['Confirm your consent before submitting.']);
    inFlight.current = true;
    setPending(true);
    setErrors([]);
    try {
      const fields = new FormData();
      for (const [name,value] of Object.entries(values)) fields.set(name,value);
      fields.set('submissionId',requestId.current);
      fields.set('locationMode',mode);
      if (mode === 'PIN' && pin) {
        fields.set('latitude',pin.latitude);
        fields.set('longitude',pin.longitude);
      }
      fields.set('consent','yes');
      fields.set('consentVersion',consentVersion);
      for (const {file,kind,requestId} of attachments) {
        fields.append('documents',file);
        fields.append('documentMetadata',JSON.stringify({kind,requestId}));
      }
      const response = await fetch('/partner/apply/api',{method:'POST',body:fields,signal:AbortSignal.timeout(20000),cache:'no-store'});
      const result = await response.json();
      if (!response.ok || !result.reference) {
        setUncertain(response.status >= 500);
        showErrors(result.errors?.length ? result.errors : ['We could not confirm submission. Retry to check the same application.']);
        return;
      }
      setReceipt(result);
      setAttachments([]);
      setValues(initialDetails);
      setPin(null);
      setConsent(false);
      setDraft(null);
      try { sessionStorage.removeItem(wizardDraftKey); } catch { /* Optional storage. */ }
      requestAnimationFrame(() => heading.current?.focus());
    } catch {
      setUncertain(true);
      showErrors(['We could not confirm submission. Retry to check the same application.']);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (receipt) return <section className="form-card apply-receipt" id="kitchen-application">
    <div className="apply-receipt-heading">
      <span className="apply-receipt-mark" aria-hidden="true">✓</span>
      <div><h2 tabIndex={-1} ref={heading}>Application received</h2>
        <p><strong className="apply-status">Pending verification</strong></p></div>
    </div>
    <p>Save your reference and verify your mobile number to track your application. You can sign in to Qavoo Partner after approval.</p>
    <div className="apply-reference"><strong>Application reference</strong><p className="reference">{receipt.reference}</p></div>
    <p className="apply-muted">{receipt.receiptDelivery === 'SAVED_TO_LOCAL_INBOX' ? 'Receipt saved to the local test inbox. This preview sends no email.'
      : receipt.receiptDelivery === 'QUEUED' ? 'Receipt queued for the local test inbox. You can track your application now.'
        : 'Receipt email status is unavailable. You can track your application now.'}</p>
    <div className="apply-actions">
      <button type="button" className="button button-outline" onClick={async () => {
        try { await navigator.clipboard.writeText(receipt.reference); setCopyMessage('Reference copied.'); }
        catch { setCopyMessage('Select the reference above to copy it.'); }
      }}>Copy reference</button>
      <Link className="button" href="/partner/track">Track application</Link>
    </div>
    {copyMessage && <p role="status">{copyMessage}</p>}
  </section>;

  return <form id="kitchen-application" className="form-card apply-wizard" method="post" onSubmit={submit} aria-busy={pending}>
    <div className="apply-wizard-header">
      <div><p className="apply-step-label">Step {step+1} of {steps.length}</p>
        <h2 tabIndex={-1} ref={heading}>{steps[step]}</h2></div>
      <Link href="/partner/track">Already applied? Track your application</Link>
    </div>
    <progress className="apply-progress" max={steps.length} value={step+1} aria-label={`Application step ${step+1} of ${steps.length}`}/>
    {errors.length > 0 && <div className="form-errors" role="alert" tabIndex={-1} ref={problem}><ul>
      {errors.map((error,index) => <li key={index}>{error}</li>)}
    </ul></div>}
    {step === 0 && <>
      <fieldset className="apply-modes"><legend>Kitchen location</legend>
        {mapsKey && <label><input type="radio" name="location" checked={mode==='PIN'} onChange={() => {setMode('PIN');setConsent(false);}}/>
          Select on Google Maps</label>}
        <label><input type="radio" name="location" checked={mode==='MANUAL'} onChange={() => {setMode('MANUAL');setPin(null);setConsent(false);}}/>
          Enter address manually</label>
      </fieldset>
      {mode === 'PIN' && mapsKey ? pin ? <div className="apply-map">
        <p role="status" className="apply-muted">Map location confirmed. {pin.address}</p>
        <button className="button button-outline" type="button" onClick={() => {setPin(null);setConsent(false);}}>Change map location</button>
      </div> : <KitchenMapPicker mapsKey={mapsKey} onConfirm={location => {
          setPin(location);
          setValues(previous => ({...previous,address:location.address,
            locality:location.locality || (previous.address === location.address ? previous.locality : '')}));
          setConsent(false);
        }} /> : <>
        <label className="field">Kitchen address
          <textarea rows={3} value={values.address} onChange={event => update('address',event.target.value)}
            placeholder="Building, street, city and PIN code" autoComplete="street-address" maxLength={500} required/>
        </label>
        <p className="apply-muted">Qavoo will verify this address during review.</p>
      </>}
      <label className="field">Locality and city<input required maxLength={120} value={values.locality}
        onChange={event => update('locality',event.target.value)} placeholder="Jubilee Hills, Hyderabad"/></label>
    </>}
    {step === 1 && <Details {...{values,update}}/>}
    {step === 2 && <>
      <label className="field">Payout method<select required value={values.payoutMethod} onChange={event => update('payoutMethod',event.target.value)}>
        <option value="">Select a payout method</option>
        {Object.entries(payoutMethods).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <p>Payout details are entered securely in Qavoo Partner after approval.</p>
      <p>Order commission · {commission || 'See Partner Payments'}</p>
      <TermsLinks />
    </>}
    {step === 3 && <Documents {...{values,update}} attachments={attachments} add={file => {
      setAttachments(current => [...current,file]);setConsent(false);
    }} remove={id => {setAttachments(current => current.filter(item => item.requestId !== id));setConsent(false);}}/>}
    {step === 4 && <Review {...{values,attachments,consent,setConsent,go}} pin={mode === 'PIN' ? pin : null} locked={pending || uncertain}/>}
    <div className="apply-form-footer">
      <button type="button" className="apply-text-button" onClick={() => draftDialog.current?.showModal()}
        disabled={pending || uncertain} aria-haspopup="dialog">Save or restore a draft</button>
      <div className="apply-actions">
        {step > 0 && <button className="button button-outline" type="button" onClick={() => go(step-1)} disabled={pending || uncertain}>Back</button>}
        <button className="button" type="submit" disabled={pending}>{pending ? 'Submitting application…' : step === 4 ? 'Submit application' : 'Continue'}</button>
      </div>
    </div>
    {draftMessage && <p className="apply-muted apply-draft-notice" role="status">{draftMessage}</p>}
    <dialog className="apply-draft" ref={draftDialog} aria-labelledby="apply-draft-title" aria-describedby="apply-draft-description"
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const {left,right,top,bottom} = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) draftDialog.current?.close();
      }}>
      <div className="apply-draft-header">
        <h3 id="apply-draft-title">Save or restore a draft</h3>
        <button type="button" className="apply-text-button" onClick={() => draftDialog.current?.close()} autoFocus>Close</button>
      </div>
      <p id="apply-draft-description">Save contact and kitchen details in this tab for 30 minutes. You’ll confirm the location and reselect files after restoring.</p>
      <div className="apply-actions">
        <button type="button" className="button button-outline" disabled={pending || uncertain} onClick={() => localDraft('save')}>Save draft</button>
        {draft && <>
          <button type="button" className="button button-outline" disabled={pending || uncertain} onClick={() => localDraft('restore')}>Restore draft</button>
          <button type="button" className="apply-text-button" disabled={pending} onClick={() => localDraft('clear')}>Remove saved draft</button>
        </>}
      </div>
      {draftMessage && <p role="status">{draftMessage}</p>}
    </dialog>
  </form>;
}
