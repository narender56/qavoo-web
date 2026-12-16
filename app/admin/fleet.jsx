import { FinanceMode } from './environment';
import { useEffect, useRef, useState } from 'react';
import { adminFleetBody, fleetChecks, fleetLabel, rateFields, riderIssues, vehicles } from '../../lib/fleet.mjs';
import { financeMoney as money, toPaise } from '../../lib/finance.mjs';
import { affected, pollWorkspace, retryAfterMs, workspaceMessage } from '../../lib/workspace-status.mjs';
import { Confirm, date, Split, Tag, usePreviewButton } from './desk';
import './fleet.css';

const sections = {jobs:'Dispatch',applications:'Applications',riders:'Riders',zones:'Zones & rates',payouts:'Weekly payouts'};
const defaultRiderRates = {basePaise:2500,includedMeters:3000,perKmPaise:800};
const liveStatuses = ['OPEN','OFFERED','ACCEPTED','AT_KITCHEN','PICKED_UP','EN_ROUTE','ARRIVED','WAITING','REVIEW','RETURN_APPROVED'];
const finishedStatuses = ['DELIVERED','RETURNED','CLOSED'];

function dispatchView({zoneId,stage,status}, before) {
  const query = new URLSearchParams({stage});
  if (zoneId) query.set('zoneId',zoneId);
  if (status) query.set('status',status);
  if (before) query.set('before',before);
  return 'fleet&' + query;
}
const labels = {
  ASSIGN:'Assign rider', RETRY:'Resume delivery', AUTHORIZE_RETURN:'Approve return', APPROVE_COMPENSATION:'Approve adjustment',
  REVIEW_APPLICATION:'Review application', SUSPEND:'Suspend rider', REINSTATE:'Restore rider access',
  VERIFY_RIDER:'Verify renewed documents',
  REVIEW_SUSPENSION_APPEAL:'Review suspension appeal',
  HOLD_PAYOUT:'Hold rider payouts', RELEASE_PAYOUT_HOLD:'Release payout hold',
  REISSUE_INVITE:'Replace activation code', PREPARE_PAYOUT:'Prepare weekly payout', APPROVE_PAYOUT:'Approve payout',
  SUBMIT_PAYOUT:'Record submission', PAYOUT_RESULT:'Record provider result', MATCH_PAYOUT:'Match bank evidence',
  VOID_PAYOUT:'Void unpaid batch', SAVE_ZONE:'Save zone and rates',
};
const descriptions = {
  ASSIGN:'The rider can accept or decline the offer before it expires.',
  RETRY:'Resume the same trip and assigned rider once the issue is resolved.',
  AUTHORIZE_RETURN:'The rider records the physical return. A return does not initiate a customer refund.',
  SUSPEND:'Suspension blocks new rider work and disables rider access. Resolve any active custody before suspending.',
  REISSUE_INVITE:'Share the new activation code securely with this rider. The previous code will stop working.',
  PREPARE_PAYOUT:'Reserve eligible earnings for this weekly cycle. No bank transfer will be made.',
  APPROVE_PAYOUT:'Approve the reviewed amount for submission. The rider has still not been paid.',
  SUBMIT_PAYOUT:'Record a provider attempt. Record the provider outcome separately.',
  MATCH_PAYOUT:'Match an independently checked bank reference and amount to the confirmed provider result.',
  VOID_PAYOUT:'Release the reserved earnings from this unpaid batch.',
  HOLD_PAYOUT:'Pause new payout actions while preserving transfer evidence already in progress.',
  RELEASE_PAYOUT_HOLD:'Allow eligible new payout actions once the hold is resolved.',
  SAVE_ZONE:'New offers and checkout quotes use these rates. Accepted offers keep their recorded amount.',
};
const withReason = new Set(['REVIEW_APPLICATION','SUSPEND','REINSTATE','VERIFY_RIDER','RETRY','AUTHORIZE_RETURN',
  'APPROVE_COMPENSATION','REVIEW_SUSPENSION_APPEAL','HOLD_PAYOUT','RELEASE_PAYOUT_HOLD']);
const note = status => ['REVIEW','OFFERED','NEEDS_INFO','APPEAL_PENDING','UNKNOWN','RETURN_APPROVED'].includes(status) ? 'amber'
  : ['DELIVERED','APPROVED','ACTIVE','RECONCILED'].includes(status) ? 'green' : 'blue';
const statuses = items => [...new Set(items.map(item => item.status).filter(Boolean))].sort();
const critical = id => id?.slice(0,100);

function Fact({label,children}) {
  if (children == null || children === '' || children === false) return null;
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function ActionForm({action,row,riders,busy,onCancel,submit}) {
  const [preview,setPreview] = useState(null);
  const [decision,decide] = useState(action === 'REVIEW_SUSPENSION_APPEAL' ? 'REINSTATE' : 'APPROVE');
  const [outcome,setOutcome] = useState(['CONFIRMED','RECONCILED'].includes(row.status) ? 'RETURNED' : 'CONFIRMED');
  const [error,fail] = useState('');
  const button = usePreviewButton(preview);
  const candidates = riders.filter(rider => rider.zoneId === row.zoneId && rider.status === 'ACTIVE' && rider.availability && rider.id !== row.riderId);
  function prepare(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const {reason,riderId,cycle,evidenceRef,destinationHint} = form;
    const input = {
      action,id:row.id,version:row.version,requestId:crypto.randomUUID(),reason,riderId,cycle,
      evidenceRef,result:outcome,amountPaise:toPaise(form.amount),decision,
      peak:form.peak === 'on',weather:form.weather === 'on',
      tipPaise:form.tip ? toPaise(form.tip) : undefined,
      destinationHint,documentsExpireAt:form.expires ? new Date(form.expires + 'T23:59:59+05:30').toISOString() : undefined,
      checks:Object.fromEntries(Object.keys(fleetChecks).map(key => [key,form[key] === 'on'])),
    };
    const body = adminFleetBody(input);
    if (!body) return fail('Check the reason, amounts and required evidence.');
    fail('');
    setPreview(body);
  }
  async function save() {
    const result = await submit(preview);
    if (result) onCancel();
    else fail('The action could not be confirmed. Refresh if the record has changed.');
  }
  return <section className="desk-editor fleet-editor">
    {error && <p role="alert">{error}</p>}
    <form hidden={!!preview} onSubmit={prepare}>
      <h3>{labels[action]}</h3>
      {descriptions[action] && <p>{descriptions[action]}</p>}
      <fieldset disabled={busy}>
        {action === 'ASSIGN' && <><label>Available rider<select name="riderId" required defaultValue=""><option value="" disabled>Choose a rider</option>
          {candidates.map(rider => <option key={rider.id} value={rider.id}>{rider.name}</option>)}</select>
          {!candidates.length && <small>No available rider in this zone.</small>}</label>
          <label className="desk-check"><input name="peak" type="checkbox"/>Add snapshotted peak pay</label>
          <label className="desk-check"><input name="weather" type="checkbox"/>Add snapshotted weather pay</label>
          <label>Simulated Qavoo-funded tip (₹)<input name="tip" inputMode="decimal" placeholder="0.00"/></label>
        </>}
        {action === 'PREPARE_PAYOUT' && <>
          <label>Rider<select name="riderId" required defaultValue={row.id ?? ''}><option value="" disabled>Choose a rider</option>
            {riders.map(rider => <option key={rider.id} value={rider.id}>{rider.name}</option>)}</select></label>
          <label>Week starting Monday (IST)<input name="cycle" type="date"/><small>Blank uses the previous completed week.</small></label>
        </>}
        {action === 'REVIEW_APPLICATION' && <>
          <label>Decision<select value={decision} onChange={event => decide(event.target.value)}><option value="APPROVE">Approve</option>
            <option value="NEEDS_INFO">Request information</option><option value="REJECT">Reject</option></select></label>
          {decision === 'APPROVE' && <div className="fleet-checks">
            {Object.entries(fleetChecks).map(([key,label]) => <label className="desk-check" key={key}><input name={key} type="checkbox" required/>{label} checked</label>)}
            <label>Documents valid through (IST)<input name="expires" type="date" required/></label>
            <label>Masked payout destination<input name="destinationHint" placeholder="Bank •••• 4920" maxLength={50} required/></label>
          </div>}
        </>}
        {action === 'VERIFY_RIDER' && <label>Documents valid through (IST)<input name="expires" type="date" required/></label>}
        {action === 'REVIEW_SUSPENSION_APPEAL' && <label>Appeal decision<select value={decision}
          onChange={event => decide(event.target.value)}><option value="REINSTATE">Restore access</option>
          <option value="UPHOLD">Uphold suspension</option></select></label>}
        {action === 'PAYOUT_RESULT' && <label>Provider outcome<select value={outcome} onChange={event => setOutcome(event.target.value)}>
          {(['CONFIRMED','RECONCILED'].includes(row.status) ? ['RETURNED'] : ['CONFIRMED','UNKNOWN','FAILED'])
            .map(key => <option key={key} value={key}>{fleetLabel(key)}</option>)}
        </select></label>}
        {(action === 'MATCH_PAYOUT' || action === 'PAYOUT_RESULT' && outcome !== 'UNKNOWN') &&
          <label>{action === 'MATCH_PAYOUT' ? 'Bank evidence reference' : 'Provider evidence reference'}
            <input name="evidenceRef" pattern="[A-Za-z0-9][A-Za-z0-9._/\-]{2,79}" maxLength={80} required/></label>}
        {['MATCH_PAYOUT','APPROVE_COMPENSATION'].includes(action) &&
          <label>Amount (₹)<input name="amount" inputMode="decimal" placeholder="0.00" required/></label>}
        {withReason.has(action) && <label>{action === 'REVIEW_APPLICATION' ? 'Review reason' : 'Staff reason'}
          <textarea name="reason" minLength={10} maxLength={300} rows={3} required/></label>}
      </fieldset>
      <div className="desk-actions"><button className="primary" ref={button} disabled={busy}>Preview action</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button></div>
    </form>
    {preview && <Confirm label={labels[action]} summary="Review the action" busy={busy} onSave={save}
      danger={['SUSPEND','VOID_PAYOUT','AUTHORIZE_RETURN'].includes(action)} onCancel={() => setPreview(null)}>
      <dl className="fleet-facts">
        <Fact label="Action">{labels[action]}</Fact><Fact label="Record">{critical(row.name || row.id || preview.riderId)}</Fact>
        <Fact label="Current stage">{row.status && fleetLabel(row.status)}</Fact>
        <Fact label="Decision">{preview.decision && fleetLabel(preview.decision)}</Fact>
        <Fact label="Provider outcome">{preview.result && fleetLabel(preview.result)}</Fact>
        <Fact label="Reference">{preview.evidenceRef}</Fact>
        <Fact label="Amount">{(preview.amountPaise ?? row.amountPaise) != null ? money(preview.amountPaise ?? row.amountPaise) : null}</Fact>
        <Fact label="Rider">{riders.find(rider => rider.id === preview.riderId)?.name}</Fact>
        <Fact label="Reason">{preview.reason}</Fact>
        <Fact label="Peak pay">{preview.peak ? 'Included' : null}</Fact>
        <Fact label="Weather pay">{preview.weather ? 'Included' : null}</Fact>
        <Fact label="Simulated tip">{preview.tipPaise != null ? money(preview.tipPaise) : null}</Fact>
      </dl>
      {descriptions[action] && <p>{descriptions[action]}</p>}
    </Confirm>}
  </section>;
}

function ZoneEditor({zone,kitchens,busy,submit,close}) {
  const [preview,show] = useState(null);
  const [error,fail] = useState('');
  const button = usePreviewButton(preview);
  const startingRates = zone ? (zone.rates ?? {}) : defaultRiderRates;
  function review(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const rates = Object.fromEntries(Object.keys(rateFields).map(key => [key,key === 'includedMeters' ?
      Number(form.get(key)) : toPaise(form.get(key))]));
    const body = adminFleetBody({action:'SAVE_ZONE',id:zone?.id || form.get('id'),version:zone?.version ?? 0,
      requestId:crypto.randomUUID(),name:form.get('name'),cityCode:form.get('cityCode'),enabled:form.get('enabled') === 'on',
      deliveryFeePaise:toPaise(form.get('deliveryFee')),kitchenIds:form.getAll('kitchens'),rates});
    if (!body) return fail('Check the zone, city code and prices.');
    fail('');
    show(body);
  }
  return <section className="desk-editor fleet-editor">
    <h3>{zone ? 'Edit service zone' : 'New service zone'}</h3>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={review} hidden={!!preview}>
      <fieldset disabled={busy}>
        {!zone && <label>Zone ID<input name="id" placeholder="hyderabad-west" pattern="[A-Za-z0-9_\-]+" maxLength={80} required/></label>}
        <label>Zone name<input name="name" defaultValue={zone?.name} minLength={2} maxLength={80} required/></label>
        <label>Verified city code<input name="cityCode" defaultValue={zone?.cityCode} placeholder="IN/TS/HYDERABAD" required/></label>
        <label className="desk-check"><input name="enabled" type="checkbox" defaultChecked={!!zone?.enabled}/>Accept new managed deliveries</label>
        <label>Customer delivery charge (₹)<input name="deliveryFee" inputMode="decimal" defaultValue={(zone?.deliveryFeePaise ?? 0) / 100} required/></label>
        <div className="fleet-rate-grid">
          {Object.entries(rateFields).map(([key,label]) => <label key={key}>{label}<input name={key} required
            inputMode={key === 'includedMeters' ? 'numeric' : 'decimal'} defaultValue={(startingRates[key] ?? 0) / (key === 'includedMeters' ? 1 : 100)}/></label>)}
        </div>
        <div className="fleet-checks"><strong>Kitchen coverage</strong>
          {kitchens.map(kitchen => <label className="desk-check" key={kitchen.id}><input type="checkbox" name="kitchens"
            value={kitchen.id} defaultChecked={zone?.kitchenIds?.includes(kitchen.id)}/>{kitchen.name}</label>)}
          {!kitchens.length && <p>No kitchens are available in your view.</p>}
        </div>
      </fieldset>
      <div className="desk-actions"><button className="primary" ref={button} disabled={busy}>Preview zone</button>
        <button type="button" onClick={close} disabled={busy}>Cancel</button></div>
    </form>
    {preview && <Confirm label="Save zone and rates" summary="Review zone and prices" busy={busy} onCancel={() => show(null)}
      onSave={async () => { if (await submit(preview)) close(); else fail('Could not confirm the zone update. Review the current values.'); }}>
      <dl className="fleet-facts">
        <Fact label="Service zone">{preview.name}</Fact>
        <Fact label="New orders">{preview.enabled ? 'Enabled' : 'Paused'}</Fact>
        <Fact label="Kitchen coverage">{preview.kitchenIds.length}</Fact>
        <Fact label="Customer delivery charge">{money(preview.deliveryFeePaise)}</Fact>
        {Object.entries(rateFields).map(([key,label]) => <Fact key={key} label={label}>
          {key === 'includedMeters' ? preview.rates[key].toLocaleString('en-IN') : money(preview.rates[key])}</Fact>)}
      </dl>
      <p>{descriptions.SAVE_ZONE}</p>
    </Confirm>}
  </section>;
}

function Record({row,section,source,submit,busy,openOrder,orderAccess,lock}) {
  const [action,choose] = useState('');
  useEffect(() => {
    lock(Boolean(action));
    return () => lock(false);
  },[action,lock]);
  const zone = source.zones?.find(item => item.id === row.zoneId);
  const rider = source.riders?.find(item => item.id === row.riderId);
  const actions = (row.actions ?? []).filter(key => Object.hasOwn(labels,key));
  if (section === 'zones' && source.permissions?.configure) actions.push('SAVE_ZONE');
  return <>
    <div className="desk-line"><h2>{row.name || rider?.name || (section === 'payouts' ? 'Weekly payout' : row.kitchenName || 'Delivery job')}</h2>
      <Tag tone={note(row.status)}>{row.status ? fleetLabel(row.status) : row.enabled ? 'Enabled' : 'Paused'}</Tag></div>
    <p className="desk-id">{row.id}</p>
    <dl className="fleet-facts">
      <Fact label="Service zone">{zone?.name || row.zoneId}</Fact>
      <Fact label="Rider">{section !== 'payouts' && (rider?.name || row.riderId)}</Fact>
      <Fact label="Vehicle">{vehicles[row.vehicle] || row.vehicle}</Fact>
      <Fact label="Availability">{row.availability == null ? null : row.availability ? 'Available' : 'Unavailable'}</Fact>
      <Fact label="Documents expire">{row.documentsExpireAt && date(row.documentsExpireAt)}</Fact>
      <Fact label="Verified city">{row.cityCode}</Fact>
      <Fact label="Customer delivery charge">{row.deliveryFeePaise != null ? money(row.deliveryFeePaise) : null}</Fact>
      <Fact label="Distance">{(row.distanceMeters ?? row.meters) != null ? ((row.distanceMeters ?? row.meters) / 1000).toFixed(1) + ' km' : null}</Fact>
      <Fact label="Offer ends">{row.offerExpiresAt && date(typeof row.offerExpiresAt === 'number' ? new Date(row.offerExpiresAt).toISOString() : row.offerExpiresAt)}</Fact>
      <Fact label="Offered pay">{row.offeredPaise != null ? money(row.offeredPaise) : null}</Fact>
      <Fact label="Rider earnings">{(row.earnedPaise ?? row.earningPaise) != null ? money(row.earnedPaise ?? row.earningPaise) : null}</Fact>
      <Fact label="Reason">{row.reason || (row.issue && (riderIssues[row.issue] || fleetLabel(row.issue)))}</Fact>
      <Fact label="Access status">{row.credentialState && fleetLabel(row.credentialState)}</Fact>
      <Fact label="Suspension reason">{row.suspension?.reason}</Fact>
      <Fact label="Appeal">{row.suspension?.appealStatus && fleetLabel(row.suspension.appealStatus)}</Fact>
      <Fact label="Appeal reason">{row.suspension?.appealReason}</Fact>
      <Fact label="Payout hold">{row.payoutHold?.reason}</Fact>
      <Fact label="Hold recorded">{row.payoutHold?.at && date(row.payoutHold.at)}</Fact>
      <Fact label="Week starting">{row.cycle}</Fact>
      <Fact label="Payout amount">{row.amountPaise != null ? money(row.amountPaise) : null}</Fact>
      <Fact label="Masked destination">{row.destinationHint}</Fact>
      <Fact label="Provider reference">{row.providerRef}</Fact>
      <Fact label="Bank matched">{row.matchedAt && date(row.matchedAt)}</Fact>
      <Fact label="Latest update">{row.updatedAt && date(row.updatedAt)}</Fact>
    </dl>
    {section === 'zones' && <section className="desk-ticket"><h3>Rider rates</h3><dl className="fleet-facts">
      {Object.entries(rateFields).map(([key,label]) => <Fact key={key} label={label}>
        {row.rates?.[key] == null ? 'Unavailable' : key === 'includedMeters' ? row.rates[key] : money(row.rates[key])}</Fact>)}</dl></section>}
    {section === 'payouts' && <p><FinanceMode/>. Approval, provider confirmation and bank matching are separate steps.</p>}
    {section === 'jobs' && row.history?.length > 0 && <section className="desk-ticket">
      <h3>Dispatch history</h3>
      <ol className="desk-events">{row.history.map((item,index) => <li key={index}>
        <strong>{labels[item.action] || fleetLabel(item.action)}</strong><br/>
        <small>{fleetLabel(item.state)} · {fleetLabel(item.actorType)} · {date(item.at)}</small>
      </li>)}</ol>
    </section>}
    <div className="desk-actions">{actions.map(key => <button key={key} disabled={busy || !!action} onClick={() => choose(key)}>{labels[key]}</button>)}
      {section === 'jobs' && orderAccess(row.kitchenId) && <button type="button" disabled={busy} onClick={() => openOrder(row.id)}>Open linked order</button>}
    </div>
    {action === 'SAVE_ZONE' ? <ZoneEditor zone={row} kitchens={source.kitchens ?? []} busy={busy} submit={submit} close={() => choose('')}/>
      : action && <ActionForm {...{action,row,busy,submit}} riders={source.riders ?? []} key={action} onCancel={() => choose('')}/>}
  </>;
}

export function Fleet({data,busy,request,clear,openOrder,orderAccess}) {
  const [source,setSource] = useState(data);
  const [section,select] = useState(data.permissions?.payoutRead && !data.permissions?.dispatch && !data.jobs?.length ? 'payouts' : 'jobs');
  const [status,filter] = useState('');
  const [query,setQuery] = useState({zoneId:'',stage:data.stage ?? 'ACTIVE',status:''});
  const [older,setOlder] = useState(false);
  const [pageError,setPageError] = useState('');
  const [editor,edit] = useState('');
  const [recordEditing,lock] = useState(false);
  const [invite,showInvite] = useState('');
  const [working,setWorking] = useState(false);
  const [error,fail] = useState('');
  const [stale,markStale] = useState(false);
  const [notice,noteText] = useState('');
  const job = useRef(null);
  const cooldown = useRef(0);
  useEffect(() => { setSource(data); },[data]);
  useEffect(() => () => job.current?.abort(),[]);
  useEffect(() => {
    if (section !== 'jobs' || query.stage !== 'ACTIVE' || older || busy || working || editor || recordEditing) return;
    async function update(signal) {
      if (job.current) return;
      if (Date.now() < cooldown.current) return {error:'The service is busy.',kind:'busy',
        retryAfter:String(Math.ceil((cooldown.current - Date.now()) / 1000))};
      const result = await request(dispatchView(query),null,signal);
      if (signal.aborted) return;
      if (job.current) return;
      if (result.status === 401) return clear(result.error);
      if (result.status === 403) { setSource(null); showInvite(''); }
      if (result.data) { setSource(result.data); markStale(false); fail(''); }
      else {
        markStale(true);
        fail(workspaceMessage(result));
      }
      return result;
    }
    return pollWorkspace(update,10000);
  },[section,query,older,busy,working,editor,recordEditing,request,clear]);

  async function refresh(filters = query, before = null, target = section) {
    if (job.current || Date.now() < cooldown.current) return;
    const controller = new AbortController();
    job.current = controller;
    setWorking(true);
    const result = await request(target === 'jobs' ? dispatchView(filters,before) : 'fleet',null,controller.signal);
    if (controller.signal.aborted) return;
    job.current = null;
    setWorking(false);
    if (result.status === 401) return clear(result.error);
    if (result.data) {
      if (before) {
        setSource(current => {
          const present = new Set((current.jobs ?? []).map(row => row.id));
          return {...current,nextCursor:result.data.nextCursor,
            jobs:[...(current.jobs ?? []),...(result.data.jobs ?? []).filter(row => !present.has(row.id))]};
        });
        setOlder(true);
      } else {
        setSource(result.data);
        setQuery(filters);
        setOlder(false);
      }
      setPageError('');
      fail('');
      markStale(false);
    }
    else {
      if (result.status === 403) { setSource(null); showInvite(''); }
      if (before) setPageError(result.error || 'Could not load more dispatch jobs.');
      else { markStale(true); fail(workspaceMessage(result)); }
      cooldown.current = Date.now() + (retryAfterMs(result.retryAfter) ?? 0);
    }
  }
  async function submit(body) {
    if (job.current || stale) return false;
    const controller = new AbortController();
    job.current = controller;
    setWorking(true);
    fail('');
    noteText('');
    showInvite('');
    const result = await request(null,{type:'fleet',...body},controller.signal);
    if (controller.signal.aborted) return false;
    job.current = null;
    setWorking(false);
    if (result.status === 401) { clear(result.error); return false; }
    if (!result.data) {
      if (affected(result)) {
        markStale(true);
        cooldown.current = Date.now() + (retryAfterMs(result.retryAfter) ?? 0);
        fail(result.error + ' Outcome unverified. Refresh this record before repeating the action.');
      } else fail(result.error || 'The action could not be confirmed.');
      return false;
    }
    if (result.data.inviteCode) showInvite(result.data.inviteCode);
    noteText('Fleet update recorded.');
    await refresh();
    return true;
  }

  const disabled = busy || working;
  const items = source?.[section] ?? [];
  const rows = status && section !== 'jobs' ? items.filter(row => row.status === status) : items;
  return <div className="desk fleet" aria-busy={working}>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {stale && source && <p role="status">Showing the last confirmed dispatch records. Refresh the selection before making changes.</p>}
    {source && <>
      {invite && <section className="fleet-invite" role="status"><h2>Rider activation code</h2>
        <p>Share it privately with this rider. The code is shown once and expires in 24 hours.</p><code>{invite}</code>
        <div className="desk-actions"><button onClick={async () => {
          try { await navigator.clipboard.writeText(invite); noteText('Activation code copied.'); }
          catch { noteText('Select the code to copy it.'); }
        }}>Copy code</button><button onClick={() => showInvite('')}>Hide code</button></div>
      </section>}
      <nav className="desk-tabs" aria-label="Fleet sections">
        {Object.entries(sections)
          .filter(([key]) => key !== 'payouts' || source.permissions?.payoutRead)
          .map(([key,label]) => <button key={key} aria-pressed={section === key} disabled={disabled}
            onClick={() => {select(key);filter('');edit('');showInvite('');refresh(query,null,key);}}>{label}</button>)}
      </nav>
      <div className="desk-line fleet-tools">
        {section === 'jobs' ? <>
          <label>Zone<select value={query.zoneId} disabled={disabled} onChange={event => refresh({...query,zoneId:event.target.value})}>
            <option value="">All permitted zones</option>{(source.zones ?? []).map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
          </select></label>
          <label>Queue<select value={query.stage} disabled={disabled} onChange={event => refresh({...query,stage:event.target.value,status:''})}>
            <option value="ACTIVE">Active dispatch</option><option value="COMPLETED">Closed jobs</option><option value="ALL">All jobs</option>
          </select></label>
          <label>Filter by status<select value={query.status} disabled={disabled} onChange={event => refresh({...query,status:event.target.value})}>
            <option value="">All statuses</option>{(query.stage === 'ACTIVE' ? liveStatuses : query.stage === 'COMPLETED' ? finishedStatuses
              : [...liveStatuses,...finishedStatuses]).map(key => <option key={key} value={key}>{fleetLabel(key)}</option>)}
          </select></label>
        </> : !!statuses(items).length && <label>Filter by status<select value={status} onChange={event => filter(event.target.value)}>
          <option value="">All statuses</option>{statuses(items).map(key => <option key={key} value={key}>{fleetLabel(key)}</option>)}</select></label>}
        <div className="desk-actions">
          <button disabled={disabled} onClick={() => refresh()}>{working ? 'Updating…' : 'Refresh fleet'}</button>
          {section === 'zones' && source.permissions?.configure &&
            <button className="primary" disabled={disabled || !!editor} onClick={() => edit('ZONE')}>New zone</button>}
          {section === 'payouts' && source.permissions?.payoutPrepare &&
            <button className="primary" disabled={disabled || !!editor} onClick={() => edit('PAYOUT')}>Prepare weekly payout</button>}
        </div>
      </div>
      {editor === 'ZONE' && <ZoneEditor kitchens={source.kitchens ?? []} busy={disabled || stale} submit={submit} close={() => edit('')}/>}
      {editor === 'PAYOUT' && <ActionForm action="PREPARE_PAYOUT" row={{}} riders={source.riders ?? []}
        busy={disabled || stale} submit={submit} onCancel={() => edit('')}/>}
      <Split key={section + query.zoneId + query.stage + query.status} label={sections[section]} rows={rows} busy={disabled} renderItem={row => <>
        <span className="desk-line"><strong>{row.name || row.kitchenName || (row.cycle ? 'Week of ' + row.cycle : '#' + row.id.slice(0,12))}</strong>
          <Tag tone={note(row.status)}>{row.status ? fleetLabel(row.status) : row.enabled ? 'Enabled' : 'Paused'}</Tag></span>
        <span>{row.zoneName || row.zoneId || row.cityCode || row.id}</span>
      </>}>
        {row => <Record {...{row,section,source,submit,openOrder,orderAccess,lock}} busy={disabled}/>}
      </Split>
      {section === 'jobs' && pageError && <p role="alert">{pageError}</p>}
      {section === 'jobs' && source.nextCursor && <button type="button" disabled={disabled}
        onClick={() => refresh(query,source.nextCursor)}>{pageError ? 'Retry loading jobs' : 'Load more jobs'}</button>}
    </>}
  </div>;
}
