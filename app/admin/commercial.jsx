import { useHosted, FinanceMode } from './environment';
import { useEffect, useRef, useState } from 'react';
import { financeMoney as money, toPaise } from '../../lib/finance.mjs';
import { inclusiveTax, needsProof, needsReason, setupActions } from '../../lib/commercial.mjs';
import { date, Split, Tag, text } from './desk';
import { FinanceAction } from './finance';
import './commercial.css';

const effective = row => Date.parse(row.effectiveAt) === 0 ? 'Initial Launch terms' : date(row.effectiveAt);
const price = (row,id) => row.offers.find(offer => offer.id === id)?.totalPaise;
const Amount = ({label,value,name}) => <label>{label}<input name={name} required type="number" step="0.01" min="0.01" max="100000" inputMode="decimal" defaultValue={value / 100}/></label>;
const Reason = () => <label>Internal reason<textarea required minLength={10} maxLength={300} name="reason" placeholder="Explain this decision in 10–300 characters."/></label>;

function Offers({row}) {
  return <div className="finance-metrics">
    {row.offers.map(offer => <div key={offer.id} className="finance-metric" data-main={offer.id === 'LAUNCH'}>
      <b>{offer.name}</b>
      <strong>{money(offer.totalPaise)} {offer.id !== 'LAUNCH' && 'once'}</strong>
      <span>{offer.maxItems ? (offer.id === 'ASSISTED' ? 'Guided' : 'Dedicated') + ' setup · up to ' + offer.maxItems + ' items' : 'Self-service for all kitchens'}</span>
      <small>{money(offer.setupPaise)} base + {money(offer.taxPaise)} tax</small>
    </div>)}
  </div>;
}

function PriceChange({editor, current, save, busy, onClose}) {
  const {row, action} = editor;
  const draft = action === 'DRAFT';
  const label = draft ? 'Submit draft' : action === 'APPROVE' ? 'Approve version' : 'Reject version';
  function prepare(fields) {
    const reason = fields.reason.trim();
    if (reason.length < 10) return null;
    if (!draft) return {action,reason,catalogVersion:row.catalogVersion};
    const setupTaxBasisPoints = toPaise(fields.rate);
    const assistedPaise = toPaise(fields.assisted);
    const restaurantPaise = toPaise(fields.restaurant);
    const terms = fields.terms.trim();
    const start = fields.start ? Date.parse(fields.start + '+05:30') : Date.now();
    if (!assistedPaise || !restaurantPaise || setupTaxBasisPoints == null || terms.length < 3 ||
        !Number.isFinite(start) || start < Date.now()-300000) return null;
    return {action,reason,baseVersion:current.catalogVersion,assistedPaise,restaurantPaise,setupTaxBasisPoints,
      effectiveAt:new Date(start).toISOString(),terms};
  }
  function preview(body) {
    const proposed = draft ? {...body,offers:current.offers.map(offer => {
      const totalPaise = offer.id === 'ASSISTED' ? body.assistedPaise : offer.id === 'RESTAURANT' ? body.restaurantPaise : 0;
      const taxPaise = inclusiveTax(totalPaise,body.setupTaxBasisPoints);
      return {...offer,totalPaise,taxPaise,setupPaise:totalPaise-taxPaise};
    })} : row;
    return <>
      <p>Current assisted and restaurant setup totals are {money(price(current,'ASSISTED'))} and {money(price(current,'RESTAURANT'))}.</p>
      <Offers row={proposed}/>
      <p>Proposed start {effective(proposed)}, subject to independent approval. Existing agreements keep their original price.</p>
      <p className="commercial-terms">{proposed.terms}</p><p>Internal reason · {body.reason}</p>
    </>;
  }
  return <FinanceAction {...{save,busy,onClose,prepare}} confirmLabel={label} prompt="Preview change" details={preview}
      invalid="Check the amounts, terms, reason and current or future start time."
      form={<>
        {draft && <>
          <div className="finance-filters">
            <Amount name="assisted" label="Assisted total (₹)" value={price(row,'ASSISTED')}/>
            <Amount name="restaurant" label="Restaurant total (₹)" value={price(row,'RESTAURANT')}/>
            <label>Included setup tax (%)<input type="number" name="rate" min="0" max="100" step="0.01" required defaultValue={row.setupTaxBasisPoints/100}/></label>
          </div>
          <label>Effective from (IST)<input type="datetime-local" name="start"/><small>Leave blank to start on approval.</small></label>
          <label>Terms shown to signed-in partners<textarea rows={5} name="terms" maxLength={1500} minLength={3} defaultValue={row.terms} required/>
            <small>Keep staff notes and personal data out of these terms.</small></label>
        </>}
        <Reason/>
      </>}>
    <h3>{draft ? 'New version' : label}</h3>
    <p>{draft ? 'Copied from ' : 'Version '}{row.catalogVersion}. Accepted terms and receipts stay unchanged.</p>
  </FinanceAction>;
}

function Pricing({desk,save,busy}) {
  const [editor, edit] = useState(null);
  const hosted = useHosted();
  const {current,history,actorId,can,demo} = desk;
  useEffect(() => edit(null), [desk]);
  const scheduled = history.find(item => item.status === 'SCHEDULED');
  const disabled = busy || !!editor;
  const form = editor && <PriceChange {...{editor,current,save,busy}} onClose={() => edit(null)}/>;
  return <>
    <section className="finance-panel">
      <div className="finance-heading">
        <div><h3>Current pricing per kitchen</h3><p>{effective(current)} · {current.catalogVersion}</p></div>
        {can.submit && <button className="primary" disabled={disabled} onClick={() => edit({row:current,action:'DRAFT'})}>New version</button>}
      </div>
      <p className="finance-note">Only Launch is public. {hosted ? 'Paid services require a configured verification provider.' : demo ? 'Optional services are visible to approved local test partners.' : 'Paid setup is disabled. Staff preview only.'}</p>
      <Offers row={current}/>
      <p>Kitchen pays the one-time setup total including {current.setupTaxBasisPoints / 100}% setup tax. All plans have ₹0 application, ₹0 monthly fee and 0% launch commission.</p>
      <p>Customers pay {money(current.platformFeePaise)} per order. Food GST is {current.gstBasisPoints / 100}%. Delivery and rounding are separate.</p>
      <div className="commercial-terms"><b>Partner terms · {current.termsVersion}</b><p>{current.terms}</p></div>
      {editor?.row === current && form}
    </section>
    <section className="finance-panel">
      <h3>Version history</h3>
      {scheduled && <p className="finance-note">Next change · {effective(scheduled)}. Another version can be approved after this takes effect.</p>}
      <div className="finance-records">
        {history.map(row => {
          const pending = row.status === 'DRAFT';
          const stale = current.catalogVersion !== row.baseVersion;
          return <details key={row.catalogVersion} className="finance-record" open={pending || undefined}>
            <summary><span><Tag tone={pending ? 'amber' : row.status === 'PUBLISHED' ? 'green' : 'blue'}>{text(row.status)}</Tag>
              <b>{effective(row)}</b><small>{row.catalogVersion}</small></span></summary>
            <Offers row={row}/>
            <p className="commercial-terms">{row.terms}</p>
            <p>Created by {row.createdBy || 'Qavoo'} · {row.reason}</p>
            {row.approvedBy && <p>Reviewed by {row.approvedBy} · {row.reviewReason}</p>}
            {pending && row.createdBy === actorId && <p>A different employee must review your draft.</p>}
            {pending && stale && <p>A newer version is active. Copy this draft to review it against current terms.</p>}
            <div className="desk-actions">
              {pending && can.approve && row.createdBy !== actorId && <>
                <button className="primary" disabled={disabled || stale || !!scheduled} onClick={() => edit({row,action:'APPROVE'})}>Approve</button>
                <button disabled={disabled} onClick={() => edit({row,action:'REJECT'})}>Reject</button>
              </>}
              {can.submit && row.status !== 'PUBLISHED' && <button disabled={disabled} onClick={() => edit({row,action:'DRAFT'})}>Copy to new draft</button>}
            </div>
            {editor?.row === row && form}
          </details>;
        })}
      </div>
    </section>
  </>;
}

export function Commercial({type,data,request,busy,clear}) {
  const [desk,show] = useState(data);
  const [error,fail] = useState('');
  const [notice,note] = useState('');
  const [working,setWorking] = useState(false);
  const job = useRef(null);
  const header = useRef(null);
  const pricing = type === 'pricing';
  useEffect(() => () => job.current?.abort(), []);
  async function run(fields) {
    const interrupted = {error:'Request interrupted. Refresh before continuing.'};
    if (job.current) return interrupted;
    const controller = new AbortController();
    job.current = controller;
    setWorking(true);
    note('');
    const post = body => request(null,{type,...body},controller.signal);
    function invalid(response) {
      if (controller.signal.aborted) return interrupted;
      if (response.status === 401) { clear(response.error); return interrupted; }
      if (response.status === 403) { show(null); fail(response.error); return interrupted; }
      return null;
    }
    const writing = fields.action !== 'DESK';
    try {
      const response = await post(fields);
      const stop = invalid(response);
      if (stop) return stop;
      if (writing && !response.data) return {error:response.error || 'Could not verify the outcome. Retry with the same details.'};
      const updated = response.data;
      if (pricing ? !updated?.current : !updated?.kitchens || (fields.kitchenId && fields.kitchenId !== updated.kitchenId)) {
        show(null);
        fail((writing ? 'Change recorded. ' : '') + (response.error || 'Refresh to see the latest details.'));
        return interrupted;
      }
      fail('');
      show(updated);
      if (writing) {
        note(pricing ? (fields.action === 'DRAFT' ? 'Draft submitted for independent review.' : 'Pricing decision recorded.') : 'Service record updated.');
        requestAnimationFrame(() => header.current?.focus());
      }
      return {saved:true};
    } finally {
      if (!controller.signal.aborted) { job.current = null; setWorking(false); }
    }
  }
  const blocked = working || busy;
  const refresh = kitchenId => run({action:'DESK',kitchenId});
  return <div className="desk finance commercial" aria-busy={working}>
    <section className="finance-toolbar">
      <div className="finance-heading">
        <div><p className="finance-eyebrow"><FinanceMode/></p>
          <h2>{pricing ? 'Plan pricing & terms' : 'Setup services'}</h2></div>
        <button disabled={blocked} onClick={() => refresh(desk?.kitchenId || undefined)}>{working ? 'Updating…' : pricing ? 'Refresh pricing' : 'Refresh services'}</button>
      </div>
      {!pricing && desk?.kitchens.length > 0 && <label>Kitchen<select value={desk.kitchenId} disabled={blocked}
        onChange={event => refresh(event.target.value)}>{desk.kitchens.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    </section>
    {error && <p role="alert">{error}</p>}
    {notice && <p className="review-success" role="status" tabIndex={-1} ref={header}>{notice}</p>}
    {desk && (pricing ? <Pricing desk={desk} busy={blocked} save={run}/> :
      <SetupWork key={desk.kitchenId} desk={desk} busy={blocked} save={run}/>)}
  </div>;
}

function WorkControls({row,busy,save}) {
  const hosted = useHosted();
  const [action,edit] = useState('');
  const actions = (row.actions || []).filter(key => Object.hasOwn(setupActions,key));
  if (!actions.includes(action)) return <div className="desk-actions">
    {actions.map(key => <button key={key} disabled={busy} onClick={() => edit(key)}>{setupActions[key]}</button>)}
  </div>;
  const renewal = action === 'RENEWAL_RESULT';
  const reference = renewal ? row.reference : action.endsWith('REFUND') ? row.refundReference : row.paymentReference;
  const label = setupActions[action];
  function prepare(fields) {
    const body = {id:row.id,kitchenId:row.kitchenId,action,version:row.version};
    if (needsReason(action)) {
      if (fields.reason.trim().length < 10 || fields.reason.includes('\n')) return null;
      body.reason = fields.reason.trim();
    }
    if (hosted && action === 'START_REFUND') {
      if (toPaise(fields.amount) !== row.amountPaise) return null;
      Object.assign(body, {reference:fields.reference.trim(), amountPaise:row.amountPaise});
    }
    if (needsProof(action)) {
      const time = fields.observed ? Date.parse(fields.observed + 'Z') : Date.now();
      if (!Number.isFinite(time) || toPaise(fields.amount) !== row.amountPaise || fields.reference !== reference) return null;
      Object.assign(body,{reference,amountPaise:row.amountPaise,evidenceId:fields.evidenceId,occurredAt:new Date(time).toISOString()});
      if (renewal) body.result = fields.result;
    }
    return body;
  }
  return <FinanceAction {...{save,prepare,busy}} onClose={() => edit('')} confirmLabel={label} prompt="Review action"
    invalid="Use the exact amount, attempt reference and time. Write any reason on one line."
    details={body => <>
      <p>{row.name || 'Renewal simulation'} · {money(row.amountPaise)} · {body.result && text(body.result)}</p>
      <p>{row.id}</p>
      {body.reference && !body.evidenceId && <p>Provider reference · {body.reference}</p>}
      {body.evidenceId && <p>Attempt · {body.reference}<br/>Evidence · {body.evidenceId}<br/>Observed · {body.occurredAt}</p>}
      {body.reason && <p>{body.reason}</p>}
      {action === 'CONFIRM_PAYMENT' && row.cancelledAt && <p>This late payment requires a full refund.</p>}
    </>}
    form={<>
      {renewal && <label>Simulated outcome<select required name="result" defaultValue="">
        <option value="" disabled>Choose an outcome</option><option value="SUCCESS">Success</option><option value="FAIL">Failure</option>
      </select></label>}
      {hosted && action === 'START_REFUND' && <>
        <label>Provider refund reference<input required name="reference" minLength={3} maxLength={120}/></label>
        <Amount label="Provider refund total (₹)" name="amount" value={row.amountPaise}/>
      </>}
      {needsProof(action) && <>
        <label>Attempt reference<input required name="reference" defaultValue={reference}/></label>
        <Amount label="Observed total (₹)" name="amount" value={row.amountPaise}/>
        <label>Unique evidence ID<input required name="evidenceId" maxLength={120} minLength={3}
          pattern="[A-Za-z0-9](?:[A-Za-z0-9._:]|/|-){2,119}" placeholder="Receipt ID"/></label>
        <label>Observed at (UTC)<input type="datetime-local" step="0.001" name="observed"/>
          <small>Leave blank to use the current time.</small></label>
      </>}
      {needsReason(action) && <Reason/>}
    </>}>
    <h3>{label}</h3>
    {action === 'DELIVER_SETUP' && <p>Verify the work is complete. Delivery records earned service revenue.</p>}
    {action === 'ASSIGN_SETUP' && row.assignedTo && <p>You will take over this assignment from {row.assignedName}.</p>}
    {action === 'START_REFUND' && <p>{hosted ? 'Record the existing refund attempt. This action does not transfer money.' : 'Start a new simulated refund attempt.'}</p>}
  </FinanceAction>;
}

function Service({row,busy,save,enabled}) {
  const paid = row.paidAt;
  const quote = ['AWAITING_PAYMENT','PAYMENT_FAILED'].includes(row.status);
  const payment = paid ? 'Confirmed' : row.status === 'PROCESSING' ? 'Processing' : row.status === 'PAYMENT_FAILED' ? 'Failed' :
    row.status === 'PAYMENT_UNKNOWN' ? 'Uncertain' : row.cancelledAt ? 'Cancelled' : 'Awaiting payment';
  return <>
    <div className="finance-heading"><h3>{row.name}</h3><Tag tone="blue">{text(row.status)}</Tag></div>
    <p>{money(row.totalPaise)} once · {money(row.setupPaise)} service + {money(row.taxPaise)} tax · up to {row.maxItems} items</p>
    <small>Agreement {row.agreementId}<br/>Terms {row.termsVersion} · Accepted {date(row.openedAt)}</small>
    {quote && <p>Quote {row.expired ? 'expired' : 'expires'} {date(row.quoteExpiresAt)}</p>}
    <div className="finance-metrics">
      <div className="finance-metric"><b>Payment</b><strong>{payment}</strong>{paid && date(paid)}</div>
      <div className="finance-metric"><b>Setup delivery</b><strong>{row.fulfilledAt ? 'Delivered' : row.cancelledAt || row.refundedAt ? 'Cancelled' : row.assignedTo ? 'Assigned' : paid ? 'Unassigned' : 'Waiting'}</strong>
        {row.assignedName && <span>Owner · {row.assignedName}</span>}{row.fulfilledAt && date(row.fulfilledAt)}</div>
    </div>
    {row.paymentReference && <small>Payment attempt · {row.paymentReference}</small>}
    {row.receipt && <p>Receipt · {row.receipt}<br/>Bank match · {row.bankMatchedAt ? date(row.bankMatchedAt) : 'Pending'}</p>}
    {row.cancelledAt && <p>Cancelled {date(row.cancelledAt)}</p>}
    {row.disputedAt && <p>Disputed {date(row.disputedAt)}</p>}
    {row.refundReference && <div className="desk-ticket"><b>{text(row.status)}</b>
      <small>Refund attempt · {row.refundReference}</small>
      {row.refundedAt ? <p>Confirmed {date(row.refundedAt)}<br/>Bank match · {row.refundMatchedAt ? date(row.refundMatchedAt) : 'Pending'}</p>
        : <p>Refund target · {date(row.refundTargetAt)}</p>}
    </div>}
    {enabled && <WorkControls {...{row,busy,save}}/>}
    <details className="finance-record"><summary>Service history ({row.events.length})</summary>
      {row.events.map((event,index) => <div key={index} className="desk-ticket">
        <b>{text(event.action)} · {text(event.status)}</b><small>{date(event.at)} · {event.actorId}</small>
        {event.reason && <p>{event.reason}</p>}{event.reference && <small>{event.reference}</small>}
        {event.evidenceId && <small>Evidence {event.evidenceId} · {date(event.occurredAt)}</small>}
      </div>)}
    </details>
  </>;
}

function SetupWork({desk,busy,save}) {
  const {works,renewals,simulated} = desk;
  if (!desk.kitchenId) return <p className="desk-empty">No kitchens are available within your access.</p>;
  return <>
    {!(desk.paidSetupEnabled ?? simulated) && <p className="finance-note">Paid setup is disabled. Previous records are read-only.</p>}
    <Split label="Setup requests" rows={works} busy={busy} empty="No paid setup requests. Kitchens can always use Launch for free."
      renderItem={row => <><b>{row.name} · {money(row.totalPaise)}</b>
        <span>{text(row.status)}</span><small>{date(row.updatedAt)}</small></>}>
      {row => <Service {...{row,busy,save}} enabled={desk.paidSetupEnabled ?? simulated}/>}
    </Split>
    <section className="finance-panel">
      <h3>Renewal simulation</h3>
      <p>Separate opt-in test with seven days of grace after the due date. Launch, ordering and settlements remain unchanged.</p>
      {!renewals.length && <small>No renewal test for this kitchen.</small>}
      {renewals.map(row => <div key={row.id + row.version} className="desk-ticket">
        <div className="finance-heading"><b>{money(row.amountPaise)} monthly · Test only</b><Tag tone="blue">{text(row.status)}</Tag></div>
        <p>Opted in {date(row.optedInAt)}</p>
        {row.optedOutAt ? <p>Opted out {date(row.optedOutAt)}</p> : <p>Due {date(row.dueAt)} · Grace ends {date(row.graceEndsAt)}</p>}
        {row.lastResult && <p>Last result · {text(row.lastResult)} on {date(row.lastResultAt)}</p>}
        {row.retryAt && row.status === 'GRACE' && <p>Retry available {date(row.retryAt)}</p>}
        {simulated && <WorkControls {...{row,busy,save}}/>}
      </div>)}
    </section>
  </>;
}
