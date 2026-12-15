import { useState } from 'react';
import { applicationStages, rejectionReasons, remedies } from '../../lib/kitchen-application.mjs';

const actions = {
  START_REVIEW: ['Start review', 'Start reviewing this application. The applicant can see the new status.'],
  REQUEST_VERIFICATION: ['Request verification', 'Route this application for phone, location, licensing and tax checks.'],
  RECORD_VERIFICATION: ['Record verification', 'Save the checked location and internal evidence for the approval decision.'],
  REQUEST_INFORMATION: ['Request information', 'Return the application for correction. The applicant must resubmit before approval.'],
  APPROVE: ['Approve', 'Grant access to Partner setup at the verified address. Orders stay paused until activation and opening.'],
  REJECT: ['Reject', 'Decline access. The applicant sees your message and available next steps.'],
  RESOLVE_APPEAL: ['Resolve appeal', 'Review the original decision and applicant’s reason independently. This records the appeal outcome.'],
};
const checks = {
  phone: 'Confirmed control of the registered number',
  location: 'Confirmed the address and entrance pin',
  licensing: 'Checked applicable food licences',
  tax: 'Checked the business and tax declarations',
};

function choices(row) {
  if (row.stage === 'SUBMITTED') return row.canReview ? ['START_REVIEW'] : [];
  if (row.stage === 'APPEAL_PENDING') return row.canAppeal ? ['RESOLVE_APPEAL'] : [];
  if (row.stage === 'INFORMATION_REQUIRED') return row.canReview ? ['REJECT'] : [];
  if (!['UNDER_REVIEW', 'VERIFICATION_PENDING'].includes(row.stage)) return [];
  return [
    ...(row.stage === 'UNDER_REVIEW' && row.canReview ? [row.verification ? 'APPROVE' : 'REQUEST_VERIFICATION'] : []),
    ...(row.canVerify && !row.verification ? ['RECORD_VERIFICATION'] : []),
    ...(row.canReview ? ['REQUEST_INFORMATION', 'REJECT'] : []),
  ];
}

function Dropdown({ label, name, values }) {
  return <label>{label}<select name={name} defaultValue="" required>
    <option value="">Select an option</option>
    {Object.entries(values).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
  </select></label>;
}

export function CaseReview({ row, busy, save, formatDate, verificationDocuments = [] }) {
  const [action, choose] = useState('');
  const [pin, setPin] = useState({ latitude: row.latitude ?? '', longitude: row.longitude ?? '' });
  const allowed = choices(row);
  const verification = action === 'RECORD_VERIFICATION';
  const rejection = action === 'REJECT';
  const appeal = action === 'RESOLVE_APPEAL';
  const message = rejection || appeal || action === 'REQUEST_INFORMATION';
  const valid = Object.values(pin).every(v => String(v).trim() && Number.isFinite(Number(v)))
    && Math.abs(pin.latitude) <= 90 && Math.abs(pin.longitude) <= 180;

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fields = Object.fromEntries(form);
    if (verification) {
      fields.latitude = Number(pin.latitude);
      fields.longitude = Number(pin.longitude);
      fields.checks = Object.fromEntries(Object.keys(checks).map(key => [key, true]));
      if (verificationDocuments.length) fields.checks.documents = form.getAll('documents');
      delete fields.documents;
    }
    if (await save({ action, id: row.id, type: 'applications', version: row.version, ...fields })) choose('');
  }

  return <>
    {row.verification && <p className="review-success">Checks recorded · Verified pin {row.verification.latitude}, {row.verification.longitude}</p>}
    {row.reasonCode && <p>{rejectionReasons[row.reasonCode]} · {remedies[row.remedy]}</p>}
    {row.stage === 'APPEAL_PENDING' && !row.canAppeal && <p>A different authorised reviewer must decide this appeal.</p>}
    <details className="case-history" open={row.stage === 'APPEAL_PENDING'}>
      <summary>Review history ({row.history.length})</summary>
      {row.history.slice().reverse().map((entry, index) => <div key={index}>
        <strong>{entry.action.replaceAll('_', ' ').toLowerCase()} · {applicationStages[entry.stage]}</strong>
        <small>{formatDate.format(new Date(entry.at))} IST</small>
        {entry.reviewerId && <small>Reviewer · {entry.reviewerId}</small>}
        {entry.message && <p>Applicant message · {entry.message}</p>}
        {entry.evidence && <p>{entry.action === 'APPEAL' ? 'Appeal reason' : 'Internal evidence'} · {entry.evidence}</p>}
      </div>)}
    </details>
    {allowed.length > 0 && !action && <div className="review-buttons">
      {allowed.map((key,i) => <button key={key} disabled={busy} className={key === 'REJECT' ? 'negative' : i ? '' : 'primary'}
        onClick={() => choose(key)}>{actions[key][0]}</button>)}
    </div>}
    {allowed.includes(action) && <form className="review-decision" onSubmit={submit}>
      <h3>{actions[action][0]}?</h3>
      <p>{actions[action][1]}</p>
      {verification && <>
        <div className="review-pin">
          {['latitude','longitude'].map((key, index) => <label key={key}>{index ? 'Longitude' : 'Latitude'}
            <input required type="number" step="any" min={index ? -180 : -90} max={index ? 180 : 90} value={pin[key]}
              onChange={event => setPin({ ...pin, [key]: event.target.value })}/>
          </label>)}
        </div>
        {valid && <a target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent(pin.latitude + ',' + pin.longitude)}>Check entered pin ↗</a>}
        {Object.entries(checks).map(([key,text]) => <label className="check" key={key === 'location' ? key + pin.latitude + pin.longitude : key}>
          <input type="checkbox" required/>{text}</label>)}
        {verificationDocuments.map(document => <label className="check" key={document}>
          <input type="checkbox" name="documents" value={document} required/>Checked {document}</label>)}
      </>}
      {rejection && <>
        <Dropdown label="Reason" name="reasonCode" values={rejectionReasons}/>
        <Dropdown label="Applicant’s next step" name="remedy" values={remedies}/>
      </>}
      {appeal && <Dropdown label="Outcome" name="decision" values={{ UPHOLD: 'Uphold rejection', REOPEN: 'Reopen for review' }}/>}
      {message && <label>Message to applicant
        <textarea required name="message" rows={3} minLength={10} maxLength={300} placeholder="Explain the decision and what to do next."/>
      </label>}
      {(verification || rejection || appeal) && <label>Internal evidence
        <textarea required name="evidence" minLength={10} maxLength={300} rows={3} placeholder="Summarise the checks. Leave out codes, bank details and document numbers."/>
      </label>}
      <div className="review-buttons">
        <button type="submit" disabled={busy || (verification && !valid)} className={rejection ? 'negative' : 'primary'}>
          {busy ? 'Saving…' : action === 'APPROVE' ? 'Confirm approval' : rejection ? 'Confirm rejection' : 'Confirm decision'}
        </button>
        <button type="button" disabled={busy} onClick={() => choose('')}>Cancel</button>
      </div>
    </form>}
  </>;
}
