import { useEffect, useRef, useState } from 'react';
import { formatAge, intakeBody, oppositeIntake } from '../../lib/monitoring.mjs';
import { Confirm, date, Tag, usePreviewButton } from './desk';
import { pollWorkspace, retryAfterMs, workspaceMessage } from '../../lib/workspace-status.mjs';
import './monitoring.css';

const serviceNames = {orders:'Orders API',payments:'Payments API',realtime:'Realtime gateway'};
const severity = {NORMAL:'Normal',WARNING:'Warning',CRITICAL:'Critical'};
const tone = {NORMAL:'green',WARNING:'amber',CRITICAL:'red'};
const intakeNames = {OPEN:'Accepting new checkouts',PAUSED:'New checkouts paused'};
const actionNames = {PAUSE:'Pause new checkouts',RESUME:'Resume new checkouts'};
const continuation = 'Already-paid orders, fulfilment, refunds and Support remain available while checkout is paused.';
const statusTime = stamp => stamp ? date(stamp) : 'Unavailable';

function Health({values}) {
  return <section className="monitor-section" aria-label="Service availability">
    <h2>Service reachability</h2>
    <p>These checks show whether each service responded. Queue signals show whether work is moving.</p>
    <div className="monitor-services">
      {Object.entries(serviceNames).map(([key,title]) => {
        const state = values?.[key];
        return <article key={key}><h3>{title}</h3>
          <Tag tone={state === 'UP' ? 'green' : state === 'DOWN' ? 'red' : 'neutral'}>
            {state === 'UP' ? 'Reachable' : state === 'DOWN' ? 'Unreachable' : 'Unknown'}</Tag>
        </article>;
      })}
    </div>
  </section>;
}

function Queues({queues}) {
  return <section className="monitor-section" aria-label="Operational queues">
    <h2>Operational queues</h2>
    {queues?.length > 0 ? <div className="monitor-queues">
      {queues.map(queue => <article key={queue.id}>
        <div className="monitor-line"><h3>{queue.label}</h3>
          <Tag tone={tone[queue.severity] || 'neutral'}>{severity[queue.severity] || 'Unknown'}</Tag></div>
        <dl>
          <div><dt>Open records</dt><dd>{Number.isSafeInteger(queue.count) ? queue.count.toLocaleString('en-IN') : 'Unavailable'}</dd></div>
          {queue.count > 0 && <div><dt>Oldest pending</dt><dd>{formatAge(queue.oldestAgeSeconds)}</dd></div>}
          {queue.oldestAt && <div><dt>First recorded</dt><dd>{statusTime(queue.oldestAt)}</dd></div>}
        </dl>
      </article>)}
    </div> : <p>Queue data is unavailable.</p>}
  </section>;
}

function Intake({intake,canChange,busy,stale,onSubmit}) {
  const [reservation,open] = useState(null);
  const [reason,write] = useState('');
  const [preview,review] = useState(null);
  const [error,fail] = useState('');
  const controls = useRef(null);
  const formHeading = useRef(null);
  const proposal = useRef(null);
  const previewButton = usePreviewButton(preview);
  const action = oppositeIntake(intake?.state);
  const changed = reservation && (reservation.version !== intake?.version || reservation.action !== action);
  const blocked = busy || stale || !canChange || !action;
  const eligible = blocked || changed;

  useEffect(() => {
    if (reservation) formHeading.current?.focus();
  },[reservation]);

  function start() {
    open({action,version:intake.version});
    fail('');
  }
  function cancel() {
    if (busy) return;
    open(null);
    review(null);
    fail('');
    write('');
    proposal.current = null;
    requestAnimationFrame(() => controls.current?.focus());
  }
  function prepare(event) {
    event.preventDefault();
    if (eligible) return;
    const signature = JSON.stringify([reservation.action,reservation.version,reason.trim()]);
    if (proposal.current?.signature !== signature) proposal.current = {signature,key:crypto.randomUUID()};
    const body = intakeBody({...reservation,reason,requestId:proposal.current.key});
    if (!body) return fail('Enter a staff reason of 10–300 characters.');
    fail('');
    review(body);
  }
  async function submit() {
    if (eligible || !preview) return;
    if (await onSubmit(preview)) {
      open(null);
      review(null);
      write('');
      proposal.current = null;
      requestAnimationFrame(() => controls.current?.focus());
    }
  }
  function useLatest() {
    if (reservation.action !== action) write('');
    open({action,version:intake.version});
    review(null);
    fail('');
  }

  const note = intake?.state === 'PAUSED'
    ? 'Customers can open their existing orders. New checkout and new UPI payment links are paused.'
    : 'This controls new checkout and new UPI payment links for all kitchens.';
  return <section className="monitor-intake" aria-labelledby="monitor-intake" data-paused={intake?.state === 'PAUSED'}>
    <div className="monitor-line"><h2 id="monitor-intake">Emergency order intake</h2>
      <Tag tone={intake?.state === 'PAUSED' ? 'amber' : intake?.state === 'OPEN' ? 'green' : 'neutral'}>
        {intakeNames[intake?.state] || 'Status unknown'}</Tag></div>
    <p>{note}</p>
    <dl className="monitor-intake-facts">
      <div><dt>Scope</dt><dd>All kitchens</dd></div>
      {intake?.changedAt && <div><dt>Last changed</dt><dd>{statusTime(intake.changedAt)}</dd></div>}
      {intake?.reason && <div><dt>Staff reason</dt><dd>{intake.reason}</dd></div>}
    </dl>
    {canChange && !reservation &&
      <button ref={controls} className={action === 'PAUSE' ? 'negative' : 'primary'} type="button" disabled={blocked}
        onClick={start}>{actionNames[action] || 'Check intake status'}</button>}
    {!canChange && <p>You have viewing access.</p>}
    {canChange && reservation && <>
      {changed && <div className="monitor-stale" role="status">
        <p>Another update changed intake. Review the current state before continuing.</p>
        <button type="button" disabled={blocked} onClick={useLatest}>Use current intake state</button>
      </div>}
      <form className="monitor-editor" hidden={!!preview} onSubmit={prepare}>
        <h3 ref={formHeading} tabIndex={-1}>{actionNames[reservation.action]}</h3>
        <p>{continuation}</p>
        <label>Staff reason<textarea value={reason} onChange={event => write(event.target.value)} minLength={10} maxLength={300}
          name="reason" rows={3} disabled={busy} required
          aria-describedby="intake-reason-hint"/></label>
        <small id="intake-reason-hint">Use one line of 10–300 characters. Keep customer details, payment references and handoff codes out of this note.</small>
        {error && <p role="alert">{error}</p>}
        <div className="desk-actions">
          <button ref={previewButton} className="primary" disabled={eligible} type="submit">Review intake change</button>
          <button disabled={busy} type="button" onClick={cancel}>Cancel</button>
        </div>
      </form>
      {preview && <Confirm label={actionNames[preview.action]} summary="Review order intake" danger={preview.action === 'PAUSE'}
        busy={busy} blocked={!!eligible} onCancel={() => review(null)} onSave={submit}>
        <dl className="monitor-intake-facts">
          <div><dt>Scope</dt><dd>All kitchens</dd></div>
          <div><dt>Current intake</dt><dd>{intakeNames[intake?.state]}</dd></div>
          <div><dt>After confirmation</dt><dd>{intakeNames[preview.action === 'PAUSE' ? 'PAUSED' : 'OPEN']}</dd></div>
          <div><dt>Staff reason</dt><dd>{preview.reason}</dd></div>
        </dl>
        <p>{continuation}</p>
        <button type="button" disabled={busy} onClick={cancel}>Discard change</button>
      </Confirm>}
    </>}
  </section>;
}

export function Monitoring({data,busy,request,clear}) {
  const [snapshot,replace] = useState(data);
  const [working,work] = useState(false);
  const [refreshing,loading] = useState(false);
  const [stale,mark] = useState('');
  const [message,note] = useState('');
  const [error,fail] = useState('');
  const read = useRef(null);
  const mutation = useRef(null);
  const cooldown = useRef(0);

  useEffect(() => {
    replace(data);
    mark('');
  },[data]);
  useEffect(() => {
    const stop = pollWorkspace(signal => refresh(signal,true),12000);
    return () => {
      stop();
      read.current?.abort();
      read.current = null;
      mutation.current?.abort();
      mutation.current = null;
    };
  },[]);

  function accessChanged(result) {
    if (result.status === 401) {
      clear(result.error);
      return true;
    }
    if (result.status === 403) {
      replace(null);
      fail(result.error || 'Monitoring access has changed.');
      return true;
    }
    return false;
  }

  async function refresh(signal, background = false) {
    if (read.current || mutation.current) return false;
    if (Date.now() < cooldown.current) return {error:'The service is busy.',kind:'busy',
      retryAfter:String(Math.ceil((cooldown.current - Date.now()) / 1000))};
    const controller = new AbortController();
    read.current = controller;
    loading(true);
    const result = await request('monitoring',null,signal ? AbortSignal.any([signal,controller.signal]) : controller.signal);
    if (controller.signal.aborted) return false;
    read.current = null;
    loading(false);
    if (accessChanged(result)) return false;
    if (result.data) {
      replace(result.data);
      mark('');
      return background ? result : result.data;
    }
    cooldown.current = Date.now() + (retryAfterMs(result.retryAfter) ?? 0);
    mark(workspaceMessage(result));
    return background ? result : false;
  }

  async function submit(fields) {
    if (mutation.current || stale) return false;
    read.current?.abort();
    read.current = null;
    loading(false);
    const controller = new AbortController();
    mutation.current = controller;
    work(true);
    fail('');
    note('');
    const result = await request(null,{type:'intake',...fields},controller.signal);
    if (controller.signal.aborted) return false;
    mutation.current = null;
    if (accessChanged(result)) { work(false); return false; }
    const recorded = Boolean(result.data?.intake);
    if (recorded) {
      replace(old => ({...old,intake:result.data.intake}));
    } else {
      fail(result.error || 'Could not confirm the change. Check the current intake state before trying again.');
      cooldown.current = Date.now() + (retryAfterMs(result.retryAfter) ?? 0);
      mark(workspaceMessage(result));
    }
    const updated = await refresh();
    if (recorded) {
      note(!updated ? 'The change was recorded. Refresh to verify current order intake.' :
        updated.intake?.version !== result.data.intake.version ? 'The change was recorded. Order intake has changed again since then.' :
          fields.action === 'PAUSE' ? 'New checkouts paused.' : 'New checkouts resumed.');
    }
    work(false);
    return recorded;
  }

  return <div className="desk monitor" aria-busy={working || refreshing}>
    <div className="monitor-line monitor-toolbar">
      <div><strong>Service health</strong><p>Latest sample · {statusTime(snapshot?.asOf)}</p></div>
      <button disabled={busy || refreshing || working} type="button" onClick={() => {fail(''); refresh();}}>
        {refreshing ? 'Refreshing…' : 'Refresh monitoring'}</button>
    </div>
    {stale && <div className="monitor-stale" role="status">
      {stale} Showing the last confirmed sample. Refresh successfully before changing order intake.
    </div>}
    {error && <p role="alert">{error}</p>}
    {message && <p className="review-success" role="status">{message}</p>}
    {snapshot && <>
      <Intake intake={snapshot.intake} canChange={snapshot.canChangeIntake} busy={busy || working} stale={stale} onSubmit={submit}/>
      <Health values={stale ? undefined : snapshot.health}/>
      <Queues queues={snapshot.queues}/>
    </>}
  </div>;
}
