import { useEffect, useRef, useState } from 'react';
import { financeMoney, toPaise } from '../../lib/finance.mjs';
import { publishingBody, publishingKinds, scheduleFromIndia } from '../../lib/publishing.mjs';
import { Confirm, date, Split, Tag, text, usePreviewButton } from './desk';
import './publishing.css';

const units = {
  platformFeePaise:'paise', gstBasisPoints:'basis points', cancelSeconds:'seconds', decisionMinutes:'minutes',
  refundHours:'hours', deliveryMaxMeters:'metres', deliveryDefaultMeters:'metres', maxItemRupees:'₹',
  supportHours:'hours', approvalLimitPaise:'paise',
};
const labelByKey = (desk, key) => desk.fields.find(field => field.key === key)?.label ?? key;
const labelByScope = (desk, scope) => desk.scopes.find(item => item.id === scope)?.label ?? scope ?? 'Global default';
const actionLabels = { APPROVE:'Approve change', REJECT:'Reject draft', WITHDRAW:'Withdraw publication' };
const destinationLabels = { HOME:'App home', SUPPORT:'Support', ORDERS:'Orders' };
const amount = paise => financeMoney(paise);

function Value({ field, value }) {
  if (value == null) return <span>Use inherited value</span>;
  if (value === '') return <span>Use built-in copy</span>;
  if (typeof value === 'boolean') return <strong>{value ? 'Enabled' : 'Disabled'}</strong>;
  if (typeof value === 'number') {
    if (field === 'platformFeePaise' || field === 'approvalLimitPaise') return <strong>{amount(value)}</strong>;
    if (field === 'gstBasisPoints') return <strong>{value / 100}%</strong>;
    return <strong>{value}{units[field] && ' ' + units[field]}</strong>;
  }
  if (typeof value === 'object' && 'discountPaise' in value) {
    return <dl className="publishing-values">
      <div><dt>Funded by</dt><dd>Qavoo</dd></div>
      <div><dt>Platform-fee discount</dt><dd>{amount(value.discountPaise)}</dd></div>
      <div><dt>Total redemptions</dt><dd>{value.maxUses}</dd></div>
      <div><dt>Per customer</dt><dd>{value.maxUsesPerCustomer}</dd></div>
      <div><dt>Total budget</dt><dd>{amount(value.budgetPaise)}</dd></div>
      <div><dt>Fulfilment</dt><dd>{value.fulfillment === 'COLLECTION' ? 'Pickup' : value.fulfillment === 'DELIVERY' ? 'Delivery' : 'Pickup and delivery'}</dd></div>
    </dl>;
  }
  if (typeof value === 'object' && 'audience' in value) {
    return <div className="publishing-message">
      <strong>{value.title}</strong><p>{value.body}</p>
      <p>{value.audience === 'partner' ? 'Partner app' : 'Customer app'} · Up to {value.limit} opted-in accounts</p>
      <p>Opens {destinationLabels[value.destination]}</p>
    </div>;
  }
  return <p className="publishing-value">{String(value)}</p>;
}

function Impact({ change, impact, desk }) {
  const { key, kind } = change;
  const showOriginal = kind === 'RULE' || kind === 'CONTENT';
  return <>
    <div className="publishing-compare" data-single={!showOriginal}>
      {showOriginal && <section><h4>Before</h4><Value field={key} value={impact.before}/></section>}
      <section><h4>{showOriginal ? 'After' : 'Campaign preview'}</h4><Value field={key} value={impact.after}/></section>
    </div>
    <dl className="publishing-values">
      <div><dt>Effective scope</dt><dd>{labelByScope(desk,impact.winner)}</dd></div>
      {kind !== 'CONTENT' && <div>
        <dt>{kind === 'MESSAGE' ? 'Eligible audience at preview' : kind === 'RULE' ? 'Kitchens with changed settings' : 'Kitchens in scope'}</dt>
        <dd>{impact.affected ?? 'Unavailable'}</dd>
      </div>}
      {impact.exampleKitchenId && <div><dt>Example kitchen</dt><dd>{desk.kitchens.find(kitchen => kitchen.id === impact.exampleKitchenId)?.name ?? impact.exampleKitchenId}</dd></div>}
      {impact.beforeTotalPaise != null && impact.afterTotalPaise != null && (
        <div><dt>₹100 pickup basket</dt><dd>{amount(impact.beforeTotalPaise)} → {amount(impact.afterTotalPaise)}</dd></div>
      )}
      <div><dt>Start</dt><dd>{change.effectiveAt ? date(change.effectiveAt) : 'At approval'}</dd></div>
      {change.expiresAt && <div><dt>End</dt><dd>{date(change.expiresAt)}</dd></div>}
    </dl>
    <p>{kind === 'MESSAGE'
      ? 'This campaign uses the local app inbox. Marketing preference is checked at delivery.'
      : kind === 'CONTENT'
        ? 'Published copy appears on the public website when the change takes effect.'
        : 'New activity uses the effective version. Existing orders and accepted agreements keep their recorded values.'}</p>
  </>;
}

function DateFields({ campaign }) {
  return <div className="finance-filters">
    <label>Start time (IST)<input type="datetime-local" name="effectiveAt"/>
      <small>Leave blank to start when approved.</small></label>
    <label>End time (IST){!campaign && ' (optional)'}
      <input type="datetime-local" name="expiresAt" required={campaign}/>
    </label>
  </div>;
}

function FieldEditor({ field, current }) {
  const staffDocuments = field.key === 'verificationDocuments';
  const sections = ['faqContent','generalTerms','paymentTerms','privacyWebsite','privacyCustomer','privacyPartner'].includes(field.key);
  return <label>
    {field.label}
    {field.type === 'boolean' ? (
      <select name="value" defaultValue={String(current)} required>
        <option value="true">Enabled</option><option value="false">Disabled</option>
      </select>
    ) : field.type === 'integer' ? (
      <input type="number" step={1} name="value" min={field.min} max={field.max} defaultValue={current ?? ''}/>
    ) : field.type === 'text' ? (
      <textarea name="value" rows={sections ? 8 : 3} maxLength={field.max ?? 16000} defaultValue={current ?? ''}/>
    ) : (
      <input name="value" type={field.type === 'email' ? 'email' : 'text'} maxLength={field.max ?? 2000}
        defaultValue={current ?? ''} placeholder={field.type === 'url' ? 'https://…' : undefined}/>
    )}
    {field.key === 'cityCode' && <small>Example IN/TS/HYDERABAD. Use the kitchen’s verified jurisdiction.</small>}
    {field.key === 'gstBasisPoints' && <small>500 basis points equals 5%.</small>}
    {staffDocuments && <small>Separate up to eight checklist items with commas. Each can be up to 48 characters.</small>}
    {sections && <small>Put each heading or question on its own first line. Put its text below it and leave a blank line between sections.</small>}
    {field.key === 'serviceCities' && <small>Enter one city per line.</small>}
  </label>;
}

function CampaignFields({ kind, original }) {
  return <>
    <label>{kind === 'COUPON' ? 'Coupon code' : 'Campaign code'}
      <input name="code" pattern="[A-Z0-9]{3,24}" maxLength={24} required className="publishing-code"
        placeholder="LOCALDEMO1" autoComplete="off"/>
      <small>Use 3 to 24 uppercase letters or numbers.</small></label>
    {kind === 'COUPON' ? <>
      <div className="finance-filters">
        <label>Platform-fee discount (₹)<input name="discount" type="number" min={1} step={1} required
          defaultValue={original ? original.discountPaise / 100 : ''}/></label>
        <label>Budget (₹)<input name="budget" inputMode="decimal" required defaultValue={original ? original.budgetPaise / 100 : ''}/></label>
        <label>Total redemptions<input name="maxUses" type="number" min={1} step={1} required defaultValue={original?.maxUses}/></label>
        <label>Redemptions per customer<input name="maxUsesPerCustomer" type="number" min={1} step={1} required defaultValue={original?.maxUsesPerCustomer ?? 1}/></label>
      </div>
      <label>Fulfilment<select name="fulfillment" defaultValue={original?.fulfillment ?? ''}>
        <option value="">Pickup and delivery</option><option value="COLLECTION">Pickup</option><option value="DELIVERY">Delivery</option>
      </select></label>
    </> : <>
      <label>Message title<input name="title" maxLength={80} required defaultValue={original?.title}/></label>
      <label>Message body<textarea name="body" maxLength={500} required rows={4} defaultValue={original?.body}/></label>
      <div className="finance-filters">
        <label>Audience<select name="audience" defaultValue={original?.audience ?? 'customer'}>
          <option value="customer">Customer app</option><option value="partner">Partner app</option>
        </select></label>
        <label>Audience limit<input name="limit" type="number" min={1} step={1} required defaultValue={original?.limit}/></label>
        <label>Open screen<select name="destination" defaultValue={original?.destination ?? 'HOME'}>
          {Object.entries(destinationLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
    </>}
  </>;
}

function editorValue(kind, field, form, reset) {
  if (kind === 'COUPON') {
    return { discountPaise:toPaise(form.discount),budgetPaise:toPaise(form.budget),maxUses:Number(form.maxUses),
      maxUsesPerCustomer:Number(form.maxUsesPerCustomer),...(form.fulfillment && {fulfillment:form.fulfillment}) };
  }
  if (kind === 'MESSAGE') return {title:form.title,body:form.body,audience:form.audience,limit:Number(form.limit),destination:form.destination};
  if (reset) return null;
  if (field.type === 'boolean') return form.value === 'true';
  if (field.type === 'integer') return form.value === '' ? undefined : Number(form.value);
  return form.value.trim();
}

function DraftEditor({ desk, kind, original, run, busy, close }) {
  const fields = desk.fields.filter(field => (field.group === 'Website') === (kind === 'CONTENT'));
  const campaign = kind === 'COUPON' || kind === 'MESSAGE';
  const [key, choose] = useState(!campaign && original ? original.key : '');
  const [scope, setScope] = useState(original?.scope ?? 'GLOBAL');
  const [reset, inherit] = useState(original != null && original.value === null);
  const [preview, show] = useState(null);
  const [error, fail] = useState('');
  const field = fields.find(item => item.key === key);
  const button = usePreviewButton(preview);
  const draft = useRef(null);
  const keys = [...new Set(fields.map(item => item.group))];
  const scopes = field?.key === 'cityCode' ? desk.kitchens.map(kitchen => ({ id:kitchen.scope,label:kitchen.name })) : desk.scopes;
  const fixedScope = kind === 'CONTENT' || kind === 'MESSAGE' || field?.globalOnly;
  const scopeValue = fixedScope ? 'GLOBAL' : scope;
  const enabled = campaign || field != null;

  async function submit(event) {
    event.preventDefault();
    if (!enabled) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const value = editorValue(kind,field,form,reset);
    const change = {
      revision:desk.revision,kind,key:campaign ? form.code : key,scope:scopeValue,value,
      effectiveAt:scheduleFromIndia(form.effectiveAt),expiresAt:scheduleFromIndia(form.expiresAt),reason:form.reason,
    };
    const signature = JSON.stringify(change);
    if (draft.current?.signature !== signature) draft.current = {signature,requestId:crypto.randomUUID()};
    const payload = publishingBody({ ...change,action:'PREVIEW',requestId:draft.current.requestId });
    if (!payload) return fail('Check the values, scope, dates and staff reason.');
    fail('');
    const result = await run(payload);
    if (result.data) show({payload,impact:result.data.preview ?? result.data});
    else fail(result.error || 'The preview could not be loaded.');
  }
  async function save() {
    const result = await run({ ...preview.payload,action:'DRAFT' });
    if (result.data) close();
    else fail(result.error || 'The draft could not be confirmed. Retry to check the same request.');
  }

  return <section className="desk-editor publishing-editor">
    <h3>{original ? 'Copy to a new draft' : 'New draft'}</h3>
    <p>{campaign ? 'Choose who can receive or redeem it, and when it ends.' : 'Review the affected scope and before and after values before submitting.'}</p>
    {error && <p role="alert">{error}</p>}
    <form hidden={!!preview} onSubmit={submit}>
      <fieldset disabled={busy}>
        {!campaign && <label>{kind === 'CONTENT' ? 'Content field' : 'Setting'}
          <select value={key} onChange={event => {
            choose(event.target.value); setScope(event.target.value === 'cityCode' ? '' : 'GLOBAL'); inherit(false);
          }} required>
            <option value="">Choose a field</option>
            {keys.map(group => <optgroup key={group} label={group}>
              {fields.filter(item => item.group === group).map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
            </optgroup>)}
          </select></label>}
        {!fixedScope && <label>Scope<select value={scopeValue} onChange={event => setScope(event.target.value)} required>
          {field?.key === 'cityCode' && <option value="">Choose a kitchen</option>}
          {scopes.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select></label>}
        {fixedScope && <p>Scope · Global</p>}
        {campaign ? <CampaignFields kind={kind} original={original?.value}/> : field && <>
          <label className="desk-check">
            <input type="checkbox" checked={reset} onChange={event => inherit(event.target.checked)}/>
            {kind === 'CONTENT' ? 'Use built-in website copy' : 'Reset to inherited value'}
          </label>
          {!reset && <FieldEditor key={field.key} field={field} current={original?.key === field.key ? original.value ?? field.default : field.default}/>}
        </>}
        <DateFields campaign={campaign}/>
        <label>Staff reason<textarea name="reason" minLength={10} maxLength={300} rows={2} required/></label>
      </fieldset>
      <div className="desk-actions">
        <button ref={button} className="primary" disabled={busy || !enabled}>{busy ? 'Loading…' : 'Preview change'}</button>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>
    {preview && <Confirm label="Submit draft" busy={busy} summary="Review the impact" onCancel={() => show(null)} onSave={save}>
      <p>{labelByKey(desk,preview.payload.key)} · {labelByScope(desk,preview.payload.scope)}</p>
      <Impact desk={desk} change={preview.payload} impact={preview.impact}/>
    </Confirm>}
  </section>;
}

function Decision({ row, action, desk, run, busy, close, onSaved }) {
  const [preview, show] = useState(null);
  const [error, fail] = useState('');
  const button = usePreviewButton(preview);
  function submit(event) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason').trim();
    show(old => old?.reason === reason ? old : { action,id:row.id,reason,requestId:crypto.randomUUID() });
    fail('');
  }
  async function save() {
    const result = await run(preview);
    if (result.data) onSaved();
    else fail(result.error || 'The decision could not be confirmed.');
  }
  return <section className="desk-editor">
    <h3>{actionLabels[action]}</h3>
    {error && <p role="alert">{error}</p>}
    <form hidden={!!preview} onSubmit={submit}>
      <label>Review reason<textarea name="reason" minLength={10} maxLength={300} rows={2} required disabled={busy}/></label>
      <div className="desk-actions">
        <button className="primary" ref={button} disabled={busy}>Preview decision</button>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>
    {preview && <Confirm label={actionLabels[action]} busy={busy} danger={action !== 'APPROVE'}
      summary={labelByKey(desk,row.key) + ' · ' + actionLabels[action]} onCancel={() => show(null)} onSave={save}>
      <p>{preview.reason}</p>
      {action === 'APPROVE' && <Impact desk={desk} change={row} impact={row.preview}/>}
      {action === 'WITHDRAW' && <p>This stops future publication or delivery. Earlier activity remains in the history.</p>}
    </Confirm>}
  </section>;
}

function Version({ row, desk, run, busy, copy, onSaved }) {
  const [action, choose] = useState('');
  const pending = row.status === 'DRAFT';
  const canDecide = pending && desk.can.approve && row.createdBy !== desk.actorId;
  const canWithdraw = desk.can.approve && (row.status === 'SCHEDULED' ||
    (row.status === 'PUBLISHED' && ['COUPON','MESSAGE'].includes(row.kind)));
  return <>
    <div className="desk-line"><h2>{labelByKey(desk,row.key)}</h2><Tag tone={pending ? 'amber' : 'blue'}>{text(row.status)}</Tag></div>
    <p>{labelByScope(desk,row.scope)} · Version {row.id}</p>
    <Impact change={row} impact={row.preview ?? {}} desk={desk}/>
    {row.usage && <section className="publishing-snapshot">
      <h3>Coupon usage</h3>
      <dl className="publishing-values">
        <div><dt>Reserved</dt><dd>{row.usage.reserved}</dd></div>
        <div><dt>Redeemed</dt><dd>{row.usage.redeemed}</dd></div>
        <div><dt>Released</dt><dd>{row.usage.released}</dd></div>
        <div><dt>Discounts applied</dt><dd>{amount(row.usage.redeemedPaise)}</dd></div>
      </dl>
    </section>}
    {row.delivery && <section className="publishing-snapshot">
      <h3>Local inbox delivery</h3>
      <dl className="publishing-values">
        {['eligible','delivered','skipped','pending','read'].map(key =>
          <div key={key}><dt>{text(key)}</dt><dd>{row.delivery[key] ?? 'Unavailable'}</dd></div>)}
      </dl>
    </section>}
    <p>Submitted by {row.createdBy} · {row.reason}</p>
    {row.approvedBy && <p>Reviewed by {row.approvedBy} · {row.reviewReason}</p>}
    {pending && row.createdBy === desk.actorId && <p>Another employee must review your draft.</p>}
    <div className="desk-actions">
      {canDecide && <>
        <button disabled={busy || !!action} className="primary" onClick={() => choose('APPROVE')}>Approve change</button>
        <button disabled={busy || !!action} onClick={() => choose('REJECT')}>Reject draft</button>
      </>}
      {canWithdraw && <button className="negative" disabled={busy || !!action} onClick={() => choose('WITHDRAW')}>Withdraw publication</button>}
      {desk.can.submit && <button disabled={busy || !!action} onClick={() => copy(row)}>Copy to a new draft</button>}
    </div>
    {action && <Decision {...{ row, action, desk, run, busy, onSaved }} close={() => choose('')}/>}
  </>;
}

function ResolvedRules({ desk, run, busy }) {
  const [id, select] = useState('');
  const [snapshot, show] = useState(null);
  const [error, fail] = useState('');
  async function lookup(event) {
    event.preventDefault();
    const result = await run({ action:'RESOLVE',kitchenId:id });
    show(result.data ?? null);
    fail(result.error || '');
  }
  return <details className="publishing-snapshot">
    <summary>Effective settings by kitchen</summary>
    <form onSubmit={lookup}>
      <label>Verified kitchen
        <select value={id} onChange={event => { select(event.target.value); show(null); }} required disabled={busy}>
          <option value="">Choose a kitchen</option>
          {desk.kitchens.map(kitchen => <option key={kitchen.id} value={kitchen.id}>{kitchen.name}</option>)}
        </select>
      </label>
      <div><button disabled={busy || !id}>Resolve values</button></div>
    </form>
    {error && <p role="alert">{error}</p>}
    {snapshot && <div className="publishing-resolved">
      {desk.fields.filter(field => field.group !== 'Website' && Object.hasOwn(snapshot.values,field.key)).map(field =>
        <section key={field.key}><h4>{field.label}</h4><Value field={field.key} value={snapshot.values[field.key]}/>
          <small>{labelByScope(desk,snapshot.winners?.[field.key])} · {snapshot.versions?.[field.key] || 'Starting policy'}</small>
        </section>)}
    </div>}
  </details>;
}

export function Publishing({ data, busy, request, clear }) {
  const [desk, show] = useState(data);
  const [kind, select] = useState('RULE');
  const [filter, restrict] = useState('');
  const [editor, edit] = useState(null);
  const [working, setWorking] = useState(false);
  const [notice, note] = useState('');
  const [error, fail] = useState('');
  const job = useRef(null);
  const heading = useRef(null);
  const start = useRef(null);
  useEffect(() => () => job.current?.abort(), []);

  function close() {
    edit(null);
    requestAnimationFrame(() => start.current?.focus());
  }
  function open(original) {
    edit({ original });
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function run(fields) {
    if (job.current) return { error:'Wait for the current request to finish.' };
    setWorking(true);
    const controller = new AbortController();
    job.current = controller;
    const result = await request(null,{ type:'publishing', ...fields },controller.signal);
    if (controller.signal.aborted) return {};
    job.current = null;
    setWorking(false);
    if (result.status === 401) clear(result.error);
    if (result.status === 403 && fields.action === 'DESK') show(null);
    if (result.data?.history) {
      show(result.data);
      if (!['DESK','PREVIEW','RESOLVE'].includes(fields.action)) note('Publication history updated.');
    }
    return result;
  }
  async function refresh() {
    fail('');
    note('');
    const result = await run({action:'DESK'});
    if (!result.data) fail(result.error || 'Could not refresh publication history.');
  }

  const disabled = busy || working;
  const history = desk?.history.filter(row => row.kind === kind) ?? [];
  const rows = history.filter(row => !filter || row.status === filter);
  const seen = [...new Set(history.map(row => row.status))];
  return <div className="desk publishing" aria-busy={working}>
    <section className="publishing-intro">
      <div className="desk-line">
        <div><h2>Manage what goes live</h2><p>Preview changes, send them for review, and track their effective versions.</p></div>
        <button disabled={disabled} onClick={refresh}>{working ? 'Updating…' : 'Refresh publishing'}</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
    {desk && <>
      <nav className="desk-tabs" aria-label="Publishing sections">
        {Object.entries(publishingKinds).map(([key,label]) => <button key={key} aria-pressed={kind === key}
          disabled={disabled} onClick={() => { select(key); restrict(''); edit(null); }}>
          {label}
        </button>)}
      </nav>
      <div className="desk-line">
        <label>Status<select value={filter} disabled={disabled} onChange={event => restrict(event.target.value)}>
          <option value="">All statuses</option>
          {seen.map(status => <option key={status} value={status}>{text(status)}</option>)}
        </select></label>
        {desk.can.submit && <button ref={start} className="primary" disabled={disabled || !!editor} onClick={() => open(null)}>New draft</button>}
      </div>
      {editor && desk.can.submit && <section ref={heading} tabIndex={-1} aria-label="Draft editor">
        <DraftEditor key={kind + (editor.original?.id || '')} {...{ desk,kind,run,close }} original={editor.original} busy={disabled}/>
      </section>}
      {kind === 'RULE' && <ResolvedRules desk={desk} run={run} busy={disabled}/>}
      <Split key={kind} label={publishingKinds[kind] + ' history'} rows={rows} busy={disabled} renderItem={row => <>
        <span className="desk-line"><strong>{labelByKey(desk,row.key)}</strong><Tag>{text(row.status)}</Tag></span>
        <span>{labelByScope(desk,row.scope)} · {date(row.effectiveAt)}</span>
      </>}>
        {row => <Version key={row.id + row.status} {...{ row,desk,run }} busy={disabled} copy={open}
          onSaved={() => note('Review decision recorded.')}/>}
      </Split>
    </>}
  </div>;
}
