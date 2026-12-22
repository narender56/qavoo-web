'use client';

import { useEffect, useRef, useState } from 'react';
import { fleetLabel, riderActions, riderIssues, vehicles } from '../../lib/fleet.mjs';
import { financeMoney as money } from '../../lib/finance.mjs';
import { affected, pollWorkspace, retryAfterMs, workspaceFetch } from '../../lib/workspace-status.mjs';

const endpoint = '/rider/api';
const expiry = stamp => typeof stamp === 'number' ? stamp : Date.parse(stamp);
const clock = stamp => Number.isFinite(expiry(stamp)) ? new Intl.DateTimeFormat('en-IN',{
  hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata',
}).format(expiry(stamp)) + ' IST' : 'Unavailable';
const lastChecked = stamp => new Intl.DateTimeFormat('en-IN',{
  dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata',
}).format(stamp) + ' IST';
const digits = value => String(value).trim().replace(/^\+91\s*/, '');
const phone = value => '+91' + digits(value);
const active = job => !['DELIVERED','RETURNED','CLOSED'].includes(job.status);

function request(fields, view, signal, options) {
  const query = new URLSearchParams(options);
  if (view) query.set('view',view);
  return workspaceFetch(endpoint + (query.size ? '?' + query : ''),fields,signal);
}

function MobileNumber({defaultValue}) {
  return <label>Mobile number<span className="rider-phone"><span>+91</span>
    <input name="phone" type="tel" inputMode="tel" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10}
      defaultValue={defaultValue} placeholder="10-digit number" required/></span></label>;
}

function Access({onLogin,initialError}) {
  const [view,choose] = useState('LOGIN');
  const [zones,setZones] = useState([]);
  const [busy,working] = useState(false);
  const [error,fail] = useState(initialError);
  const [receipt,save] = useState(null);
  const [status,setStatus] = useState(null);
  const attempt = useRef(null);
  useEffect(() => {
    if (view === 'APPLY') request(null,'zones').then(result => setZones(result.data?.zones ?? []));
  },[view]);
  function select(next) {
    choose(next);
    fail('');
    setStatus(null);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget,event.nativeEvent.submitter));
    const mobile = phone(fields.phone);
    const signature = JSON.stringify([mobile,fields.name,fields.zoneId,fields.vehicle]);
    if (view === 'APPLY' && attempt.current?.signature !== signature) {
      attempt.current = {signature,key:crypto.randomUUID()};
    }
    let payload;
    if (view === 'APPLY') payload = {action:view,phone:mobile,name:fields.name,zoneId:fields.zoneId,
      vehicle:fields.vehicle,consent:fields.consent === 'on',requestId:attempt.current.key};
    else if (view === 'STATUS') payload = {action:fields.action || view,phone:mobile,id:fields.id,intakeKey:fields.intakeKey,
      version:status?.version,vehicle:fields.vehicle,reason:fields.reason};
    else payload = {action:view,phone:mobile,password:fields.password,code:fields.code};
    fail('');
    working(true);
    const result = await request(payload);
    working(false);
    if (!result.data) return fail(result.error);
    if (view === 'APPLY') save({...result.data,key:attempt.current.key,mobile:digits(mobile)});
    else if (view === 'STATUS') setStatus(result.data);
    else onLogin();
  }

  const tracking = view === 'STATUS';
  return <div className="rider-access">
    <div className="rider-hero">
      <p className="rider-kicker">Qavoo Rider</p>
      <h1>{view === 'APPLY' ? 'Deliver with Qavoo' : tracking ? 'Track your application'
        : view === 'ACTIVATE' ? 'Activate rider access' : 'Your next delivery starts here'}</h1>
      <p>{view === 'APPLY' ? 'Share your basic details for review.'
        : tracking ? 'Use the details from your application receipt.'
        : view === 'ACTIVATE' ? 'Use the activation code from the Qavoo team and set a password.'
        : 'Sign in to see delivery offers, your active trip and weekly payouts.'}</p>
    </div>
    {receipt && view === 'APPLY' ? <section className="rider-card" aria-labelledby="rider-received">
      <h2 id="rider-received">Application received</h2>
      <p>Save both values to check your application. Treat your private tracking code like a password.</p>
      <dl className="rider-facts"><div><dt>Application ID</dt><dd>{receipt.id}</dd></div>
        <div><dt>Private tracking code</dt><dd><code>{receipt.key}</code></dd></div></dl>
      <button onClick={() => select('STATUS')}>Track this application</button>
    </section> : <form className="rider-card" onSubmit={submit} key={view}>
      <fieldset disabled={busy}>
        <legend>{view === 'LOGIN' ? 'Rider sign in' : view === 'ACTIVATE' ? 'Create your password'
          : tracking ? 'Verify application details' : 'Rider application'}</legend>
        {view === 'APPLY' && <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={80} required/></label>}
        <MobileNumber defaultValue={receipt?.mobile}/>
        {tracking && <>
          <label>Application ID<input name="id" defaultValue={receipt?.id} maxLength={100} required/></label>
          <label>Private tracking code<input name="intakeKey" type="password" autoComplete="off" defaultValue={receipt?.key} required/></label>
        </>}
        {view === 'APPLY' && <>
          <label>Service zone<select name="zoneId" required defaultValue=""><option value="" disabled>Choose your zone</option>
            {zones.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label>
          {!zones.length && <p>No zones are open or the zone list is unavailable. Reopen this form to check again.</p>}
          <Vehicle/>
          <label className="rider-check"><input type="checkbox" name="consent" required/>I agree to share these details with Qavoo for rider onboarding.</label>
          <a href="/privacy">Read the website privacy notice</a>
        </>}
        {view === 'ACTIVATE' && <label>Activation code<input name="code" type="password" autoComplete="off" required/></label>}
        {['LOGIN','ACTIVATE'].includes(view) && <label>Password<input name="password" type="password" minLength={12}
          maxLength={128} autoComplete={view === 'ACTIVATE' ? 'new-password' : 'current-password'} required/></label>}
      </fieldset>
      {tracking && status && <div className="rider-note" role="status">
        <strong>{fleetLabel(status.status)}</strong>{status.reason && <p>{status.reason}</p>}
        {status.status === 'APPROVED' && <p>Use your invitation to activate access.</p>}
      </div>}
      {tracking && status?.status === 'NEEDS_INFO' && <fieldset disabled={busy}><Vehicle value={status.vehicle}/>
        <button name="action" value="CORRECT">Send updated details</button></fieldset>}
      {tracking && status?.status === 'REJECTED' && <fieldset disabled={busy}>
        <label>Reason for appeal<textarea name="reason" minLength={10} maxLength={300} rows={3}/></label>
        <button name="action" value="APPEAL">Send appeal</button>
      </fieldset>}
      {tracking && status?.suspension && <section className="rider-note">
        <h3>Rider access · {fleetLabel(status.suspension.appealStatus)}</h3>
        <p>{status.suspension.reason}</p>
        {status.suspension.decisionReason && <p>{status.suspension.decisionReason}</p>}
      </section>}
      {tracking && status?.suspension?.appealStatus === 'AVAILABLE' && <fieldset disabled={busy}>
        <label>Reason to review your suspension<textarea name="reason" minLength={10} maxLength={300} rows={3}/></label>
        <button name="action" value="APPEAL_SUSPENSION">Appeal suspension</button>
      </fieldset>}
      {error && <p role="alert" className="rider-error">{error}</p>}
      <button className="rider-primary" disabled={busy} name="action" value={view}>{busy ? 'Checking…' : ({
        LOGIN:'Sign in',ACTIVATE:'Activate and sign in',APPLY:'Submit application',STATUS:'Check status',
      })[view]}</button>
    </form>}
    <nav className="rider-access-links" aria-label="Rider access options">
      {Object.entries({LOGIN:'Sign in',ACTIVATE:'Activate invitation',APPLY:'Apply to ride',STATUS:'Track application'})
        .filter(([key]) => key !== view).map(([key,label]) => <button key={key} type="button" disabled={busy} onClick={() => select(key)}>{label}</button>)}
    </nav>
  </div>;
}

function Vehicle({value}) {
  return <label>Vehicle<select name="vehicle" defaultValue={value || ''} required><option value="" disabled>Choose a vehicle</option>
    {Object.entries(vehicles).map(([kind,label]) => <option value={kind} key={kind}>{label}</option>)}</select></label>;
}

function Location({job,onUpdate,localOffset}) {
  const [state,setState] = useState({text:'Trip location is off.',sharing:false});
  const current = useRef(job);
  current.current = job;
  const watch = useRef(null);
  const attempt = useRef(0);
  const sending = useRef(null);

  function stop(message = 'Trip location is off.', revoke = true) {
    const wasSharing = watch.current != null;
    if (wasSharing) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    if (wasSharing && revoke) {
      const {id,version} = current.current;
      const clear = async () => {
        await sending.current;
        const result = await request({id,version,action:'LOCATION_OFF',requestId:crypto.randomUUID()});
        if (result.data?.job) onUpdate(result.data.job);
      };
      void clear();
    }
    setState({text:message,sharing:false});
  }

  useEffect(() => {
    const pause = () => { if (document.hidden && watch.current != null) stop('Location paused while this tab was hidden.'); };
    document.addEventListener('visibilitychange',pause);
    return () => { document.removeEventListener('visibilitychange',pause); stop(); };
  },[job.id]);

  function share() {
    if (!navigator.geolocation || document.hidden) return stop('Location is unavailable. You can still update the delivery.');
    setState({text:'Waiting for your first location update…',sharing:true});
    attempt.current = 0;
    watch.current = navigator.geolocation.watchPosition(async ({coords,timestamp}) => {
      if (watch.current == null || document.hidden || sending.current || Date.now() - attempt.current < 12000) return;
      attempt.current = Date.now();
      const {id,version} = current.current;
      sending.current = request({id,version,action:'LOCATION',lat:coords.latitude,lng:coords.longitude,
        observedAt:new Date(timestamp + localOffset).toISOString(),requestId:crypto.randomUUID()});
      const result = await sending.current;
      sending.current = null;
      if (watch.current == null) return;
      if (!result.data) return stop('Location could not be updated. Delivery status is still available.');
      setState({text:'Location shared at ' + clock(Date.now()) + '.',sharing:true});
    },() => stop('Location permission or position is unavailable. You can still update the delivery.'),{
      enableHighAccuracy:false,maximumAge:5000,timeout:12000,
    });
  }

  return <details className="rider-location">
    <summary>Trip location</summary>
    <p>Share your approximate location with the customer while this tab is open. Sharing is optional.</p>
    <p role="status">{state.text}</p>
    <button type="button" onClick={state.sharing ? () => stop() : share}>{state.sharing ? 'Stop sharing' : 'Share trip location'}</button>
  </details>;
}

function Job({job,run,busy,error,localOffset,onUpdate,connected}) {
  const [action,choose] = useState('');
  const [now,tick] = useState(Date.now);
  const approval = useRef(null);
  const expires = expiry(job.offerExpiresAt);
  const remaining = Math.max(0,Math.ceil((expires - (now + localOffset)) / 1000));
  const validOffer = !Number.isFinite(expires) || remaining > 0;
  const canDrop = ['PICKED_UP','EN_ROUTE','ARRIVED','WAITING'].includes(job.status);
  const canPickUp = ['ACCEPTED','AT_KITCHEN','RETURN_APPROVED'].includes(job.status) || canDrop;
  const visibleActions = (job.actions ?? []).filter(key => Object.hasOwn(riderActions,key) && (key !== 'ACCEPT' || validOffer));
  const selected = visibleActions.includes(action) ? action : '';
  useEffect(() => {
    if (!Number.isFinite(expires) || job.status !== 'OFFERED') return;
    const timer = setInterval(() => tick(Date.now()),1000);
    return () => clearInterval(timer);
  },[expires,job.status]);
  useEffect(() => { if (selected) approval.current?.focus(); },[selected]);

  return <article className="rider-card rider-job">
    <div className="rider-line"><h2>{job.kitchenName || 'Delivery order'}</h2><span className="rider-tag">{fleetLabel(job.status)}</span></div>
    <p className="rider-id">#{job.orderReference || job.id.slice(0,10)}</p>
    <dl className="rider-facts">
      {job.zoneName && <div><dt>Service zone</dt><dd>{job.zoneName}</dd></div>}
      {Number.isFinite(job.distanceMeters ?? job.meters) && <div><dt>Estimated distance</dt><dd>{((job.distanceMeters ?? job.meters) / 1000).toFixed(1)} km</dd></div>}
      {job.offeredPaise != null && <div><dt>Offered pay</dt><dd>{money(job.offeredPaise)}</dd></div>}
      {(job.earnedPaise ?? job.earningPaise) != null && <div><dt>Recorded earnings</dt><dd>{money(job.earnedPaise ?? job.earningPaise)}</dd></div>}
      {job.status === 'OFFERED' && Number.isFinite(expires) && <div><dt>Offer expiry</dt>
        <dd>{validOffer ? clock(expires) : 'Expired. Waiting for the next update.'}</dd></div>}
    </dl>
    {job.rateBreakdown && <details><summary>Pay breakdown</summary><dl className="rider-facts">
      {Object.entries({basePaise:'Base pay',distancePaise:'Extra distance',peakPaise:'Peak add-on',
        weatherPaise:'Weather add-on',tipPaise:'Tip',waitingPaise:'Waiting pay',compensationPaise:'Failed trip pay'})
        .filter(([key]) => Number.isInteger(job.rateBreakdown[key]) && job.rateBreakdown[key] >= 0)
        .map(([key,label]) => <div key={key}><dt>{label}</dt><dd>{money(job.rateBreakdown[key])}</dd></div>)}
      </dl></details>}
    {canPickUp && job.pickupAddress && <section><h3>{job.status === 'RETURN_APPROVED' ? 'Return to' : 'Pick up from'}</h3><p>{job.pickupAddress}</p></section>}
    {canDrop && job.destination && <section><h3>Deliver to</h3><p>{job.destination}</p>
      {job.recipient && <p>{job.recipient}</p>}
      {job.phone && /^\+?[0-9]{10,15}$/.test(job.phone) && <a href={'tel:' + job.phone}>Call recipient</a>}</section>}
    {job.issue && <p className="rider-note">{riderIssues[job.issue] || 'This delivery needs review.'}</p>}
    {job.status === 'AT_KITCHEN' && <p className="rider-note">Ask the kitchen to confirm your pickup before leaving with the order.</p>}
    {job.status === 'WAITING' && <p>Ask for the customer’s six-digit code only when handing over the order.</p>}
    {job.status === 'EN_ROUTE' && connected && <Location job={job} onUpdate={onUpdate} localOffset={localOffset}/>}
    {visibleActions.length > 0 && <div className="rider-actions">
      {visibleActions.map(key => <button type="button" disabled={busy} key={key}
        className={key === 'DECLINE' || key === 'REPORT' ? '' : 'rider-primary'}
        aria-pressed={selected === key} onClick={() => choose(key)}>{riderActions[key]}</button>)}
    </div>}
    {selected && <form className="rider-confirm" key={selected} onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const result = await run({action:selected,id:job.id,version:job.version,...Object.fromEntries(new FormData(event.currentTarget))});
      if (result) choose('');
    }}>
      <h3 ref={approval} tabIndex={-1}>{riderActions[selected]}</h3>
      {selected === 'DELIVER' ? connected
        ? <label>Customer delivery code<input name="code" type="password" inputMode="numeric"
          autoComplete="off" pattern="[0-9]{6}" maxLength={6} required disabled={busy}/></label>
        : <p>Reconnect and check this job before entering the customer’s code.</p>
        : selected === 'REPORT' ? <label>What happened?<select name="issue" required defaultValue=""><option value="" disabled>Choose a reason</option>
          {Object.entries(riderIssues).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        : <p>{selected === 'RETURN' ? 'Confirm the meal has been handed back to the kitchen.'
          : selected === 'ACCEPT' ? 'Accept this trip at the pay shown above.' : 'Confirm this update for the current delivery.'}</p>}
      {error && <p className="rider-error" role="alert">{error}</p>}
      <div className="rider-actions"><button className="rider-primary" disabled={busy}>Confirm</button>
        <button type="button" disabled={busy} onClick={() => choose('')}>Back</button></div>
    </form>}
  </article>;
}

function Statements({payouts,earnings,held}) {
  return <section className="rider-card"><h2>Recent weekly statements</h2>
    <p>Transfer confirmation and bank matching are recorded separately.</p>
    {held && <p className="rider-note">New payouts are on hold. Earlier payment activity stays in your statements.</p>}
    {payouts.length ? payouts.map(row => <article key={row.id} className="rider-statement">
      <div className="rider-line"><h3>{row.number ? `Payout ${row.number} · week of ${row.cycle}` : `Week of ${row.cycle}`}</h3><span className="rider-tag">{fleetLabel(row.status)}</span></div>
      <dl className="rider-facts"><div><dt>Amount</dt><dd>{money(row.amountPaise)}</dd></div>
        {row.destinationHint && <div><dt>Payout destination</dt><dd>{row.destinationHint}</dd></div>}
        {row.providerRef && <div><dt>Transfer reference</dt><dd>{row.providerRef}</dd></div>}
        {row.matchedAt && <div><dt>Matched at</dt><dd>{clock(row.matchedAt)}</dd></div>}</dl>
    </article>) : <p>No weekly payouts recorded yet.</p>}
    <h3>Recent earnings activity</h3>
    {!earnings.length && <p>No earnings recorded yet.</p>}
    {earnings.map(row => <article key={row.id} className="rider-statement">
      <div className="rider-line"><strong>{row.kind === 'COMPENSATION' ? 'Failed trip pay' : 'Delivery earnings'}</strong>
        <strong>{money(row.amountPaise)}</strong></div>
      <p>#{row.orderReference || row.jobId.slice(0,12)} · {row.payoutId ? 'Included in a payout' : 'Awaiting payout'}</p>
    </article>)}
  </section>;
}

export function RiderWorkspace() {
  const [data,setData] = useState(null);
  const [ready,setReady] = useState(false);
  const [busy,working] = useState(false);
  const [error,fail] = useState('');
  const [stale,mark] = useState('');
  const [checked,confirmUpdate] = useState('');
  const [refreshing,load] = useState(false);
  const [tab,select] = useState('jobs');
  const [historyBusy,setHistoryBusy] = useState(false);
  const [historyError,setHistoryError] = useState('');
  const generation = useRef(0);
  const pending = useRef(false);
  const draft = useRef(null);
  const writing = useRef(false);
  const checkAfter = useRef(0);

  async function refresh(initial = false, currentOnly = false, signal) {
    if (pending.current || writing.current) return;
    if (Date.now() < checkAfter.current) return {error:'The service is busy.',kind:'busy',
      retryAfter:String(Math.ceil((checkAfter.current - Date.now()) / 1000))};
    pending.current = true;
    load(true);
    const before = generation.current;
    const result = await request(undefined,undefined,signal,currentOnly ? {mode:'current'} : undefined);
    pending.current = false;
    load(false);
    if (signal?.aborted || generation.current !== before) return;
    setReady(true);
    if (result.data) {
      const serverTime = expiry(result.data.asOf);
      const observedAt = Number.isFinite(serverTime) ? serverTime : Date.now();
      const current = result.data;
      const activeJob = Object.hasOwn(current,'activeJob') ? current.activeJob : current.jobs?.find(active) ?? null;
      const clock = {clockOffset:observedAt - Date.now(),lastCheckedAt:observedAt};
      if (currentOnly) {
        setData(old => old && ({...old,rider:{...old.rider,...current.rider},activeJob,...clock}));
      } else {
        setHistoryError('');
        setData({...current,activeJob,history:current.history ?? current.jobs?.filter(job => !active(job)) ?? [],...clock});
      }
      if (!currentOnly && draft.current?.uncertain) {
        const {id} = draft.current;
        const job = activeJob?.id === id ? activeJob
          : (current.history ?? current.jobs ?? []).find(item => item.id === id);
        confirmUpdate(!id ? 'Current availability checked.'
          : job ? 'Trip #' + id + ' is ' + fleetLabel(job.status) + '.'
            : 'Trip #' + id + ' is no longer in the current assignment or recent deliveries. Contact Qavoo to verify that update.');
        draft.current.uncertain = false;
        fail('');
      }
      if (!draft.current?.uncertain) mark('');
    } else if ([401,403].includes(result.status)) {
      draft.current = null;
      setData(null);
      if (!initial) fail(result.error);
    } else {
      checkAfter.current = Date.now() + (retryAfterMs(result.retryAfter) ?? 0);
      mark(result.kind || 'unverified');
      if (initial) fail(result.error);
    }
    return result;
  }

  useEffect(() => { refresh(true); },[]);
  useEffect(() => {
    if (!data?.rider) return;
    const disconnected = () => {
      generation.current++;
      mark('offline');
    };
    const stop = pollWorkspace(signal => refresh(false,true,signal),5000);
    window.addEventListener('offline',disconnected);
    return () => {
      stop();
      window.removeEventListener('offline',disconnected);
    };
  },[data?.rider?.id]);

  function updateJob(job) {
    setData(old => {
      if (!old || (old.activeJob?.id === job.id && old.activeJob.version > job.version)) return old;
      if (job.riderId === old.rider.id && active(job)) return {...old,activeJob:job};
      const activeJob = old.activeJob?.id === job.id ? null : old.activeJob;
      if (job.riderId !== old.rider.id) return {...old,activeJob};
      return {...old,activeJob,history:[job,...(old.history ?? []).filter(item => item.id !== job.id)]};
    });
  }

  async function olderDeliveries() {
    if (historyBusy || !data?.nextCursor) return;
    setHistoryBusy(true);
    setHistoryError('');
    const currentGeneration = generation.current;
    const before = data.nextCursor;
    const result = await request(undefined,undefined,undefined,{before});
    setHistoryBusy(false);
    if (generation.current !== currentGeneration) return;
    if (result.status === 401) {
      draft.current = null;
      setData(null);
      fail(result.error);
    } else if (result.data) {
      setData(old => {
        if (!old || old.nextCursor !== before) return old;
        const present = new Set((old.history ?? []).map(job => job.id));
        return {...old,nextCursor:result.data.nextCursor,
          history:[...(old.history ?? []),...(result.data.history ?? []).filter(job => !present.has(job.id))]};
      });
    } else setHistoryError(result.error || 'Could not load older deliveries.');
  }

  async function run(fields) {
    if (busy || stale || writing.current || draft.current?.uncertain) return false;
    writing.current = true;
    fail('');
    confirmUpdate('');
    working(true);
    generation.current++;
    const signature = JSON.stringify({...fields,code:undefined});
    if (draft.current?.signature !== signature) draft.current = {signature,key:crypto.randomUUID(),id:fields.id};
    const result = await request({...fields,requestId:draft.current.key});
    writing.current = false;
    working(false);
    if (result.data) {
      draft.current = null;
      if (result.data.rider) setData(old => ({...old,rider:{...old?.rider,...result.data.rider}}));
      if (result.data.job) updateJob(result.data.job);
      return true;
    }
    if ([401,403].includes(result.status)) {
      draft.current = null;
      setData(null);
      fail(result.error);
    } else if (affected(result)) {
      draft.current.uncertain = true;
      checkAfter.current = Date.now() + (retryAfterMs(result.retryAfter) ?? 0);
      mark(result.kind || 'unverified');
      fail('Outcome unverified. Check the latest trip status before repeating this action.');
    } else {
      draft.current = null;
      fail(result.error);
      if (result.status === 409) await refresh();
    }
    return false;
  }

  const [locating, setLocating] = useState(false);
  const rider = data?.rider;
  function shareDispatchLocation() {
    if (!navigator.geolocation) { fail('Location is unavailable. You can still receive offers in your zone.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({coords,timestamp}) => {
      try {
        const shared = await run({action:'DISPATCH_LOCATION',version:rider.version,lat:coords.latitude,lng:coords.longitude,
          observedAt:new Date(timestamp + (data.clockOffset ?? 0)).toISOString()});
        if (shared) confirmUpdate('Approximate location shared for five minutes.');
      } finally { setLocating(false); }
    },() => {
      setLocating(false);
      fail('Location permission or position is unavailable. You can still receive offers in your zone.');
    },{timeout:10000,maximumAge:0});
  }
  return <div className="rider-shell">
    <header className="rider-header"><a href="/" aria-label="Qavoo home">Qavoo <span>Rider</span></a>
      {rider && <button type="button" disabled={busy} onClick={async () => {
        generation.current++;
        working(true);
        const result = await request({action:'LOGOUT'});
        working(false);
        if (result.data) { draft.current = null; setData(null); fail(''); }
        else fail(result.error);
      }}>Sign out</button>}</header>
    {!ready ? <p className="rider-loading" role="status">Checking rider access…</p>
      : !rider ? <Access onLogin={() => refresh()} initialError={error}/>
      : <section className="rider-board">
        <div className="rider-top"><div><p className="rider-kicker">Rider workspace</p><h1>{rider.name}</h1></div>
          <button type="button" disabled={busy || refreshing} onClick={() => refresh().then(result => {
            if (affected(result) && Date.now() < checkAfter.current) mark(result.kind || 'unverified');
          })}>{refreshing ? 'Refreshing…' : draft.current?.uncertain ? 'Check trip status' : 'Refresh'}</button></div>
        <div className="rider-card rider-line">
          <div><strong>{stale ? 'Availability unverified' : rider.availability ? 'Available' : 'Unavailable'}</strong>
            <p>{stale ? 'Check the latest status before accepting offers.' :
              rider.availability ? 'Ready to receive offers in your zone.' : 'You will receive no new offers.'}</p></div>
          <button disabled={busy || stale || rider.status !== 'ACTIVE'} type="button"
            onClick={() => run({action:'AVAILABILITY',version:rider.version,available:!rider.availability})}>
            {rider.availability ? 'Go unavailable' : 'Go available'}</button>
        </div>
        {rider.dispatchLocationEnabled && rider.availability && !data.activeJob && <div className="rider-card rider-line">
          <div><strong>Dispatch location</strong><p>Share an approximate location for five minutes to receive offers near a pickup.</p></div>
          <div>
            <button type="button" disabled={busy || stale || locating} onClick={shareDispatchLocation}>
              {locating ? 'Getting location…' : rider.dispatchLocationExpiresAt ? 'Refresh location' : 'Share location'}
            </button>
            {rider.dispatchLocationExpiresAt && <button type="button" disabled={busy || stale || locating}
              onClick={() => run({action:'DISPATCH_LOCATION_OFF',version:rider.version})}>Stop sharing</button>}
          </div>
        </div>}
        {rider.status === 'SUSPENDED' && <p className="rider-note" role="status">Rider access is restricted. Contact Qavoo about any current trip.</p>}
        {stale && <div className="rider-note" role="status">
          <strong>{stale === 'busy' ? 'Service busy' : stale === 'offline' ? 'Connection interrupted' : 'Trip status unverified'}</strong>
          <p>Showing the last confirmed trip. Delivery actions and location sharing are paused until the next successful check.</p>
          {data.lastCheckedAt != null && <p>Last confirmed at {lastChecked(data.lastCheckedAt)}</p>}
        </div>}
        {error && <p className="rider-error" role="alert">{error}</p>}
        {checked && <p className="rider-note" role="status">{checked}</p>}
        <nav className="rider-tabs" aria-label="Rider sections">
          <button aria-pressed={tab === 'jobs'} onClick={() => select('jobs')}>Deliveries</button>
          <button aria-pressed={tab === 'payouts'} onClick={() => select('payouts')}>Payouts</button>
        </nav>
        {tab === 'payouts' && stale && <p>Recent payout and earnings figures are from the last confirmed update.</p>}
        {tab === 'payouts' ? <Statements payouts={data.payouts ?? []} earnings={data.earnings ?? []} held={rider.payoutHeld}/> : <>
          {data.activeJob && <Job key={data.activeJob.id}
            job={stale ? {...data.activeJob,pickupAddress:null,destination:null,phone:null,recipient:null} : data.activeJob}
            localOffset={data.clockOffset ?? 0} run={run} busy={busy || stale} error={error} onUpdate={updateJob} connected={!stale}/>}
          {!data.activeJob && <section className="rider-card"><h2>{stale ? 'No confirmed delivery to show' : 'No delivery assigned'}</h2>
            <p>{stale ? 'Refresh once you reconnect to check for assignments.' :
              rider.availability ? 'New offers will appear here.' : 'Go available when you’re ready to deliver.'}</p></section>}
          {!!data.history?.length && <details className="rider-card">
            <summary>Recent deliveries</summary>
            {data.history.map(job => <p key={job.id}>#{job.orderReference || job.id.slice(0,10)} · {fleetLabel(job.status)}</p>)}
            {historyError && <p className="rider-error" role="alert">{historyError}</p>}
            {data.nextCursor && <button type="button" disabled={historyBusy || stale} onClick={olderDeliveries}>
              {historyBusy ? 'Loading deliveries…' : historyError ? 'Retry older deliveries' : 'Load older deliveries'}</button>}
          </details>}
        </>}
      </section>}
    <footer className="rider-footer"><span>Qavoo Rider</span><a href="/contact">Contact Qavoo</a></footer>
  </div>;
}
