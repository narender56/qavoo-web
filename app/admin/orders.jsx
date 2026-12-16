import { useEffect, useRef, useState } from 'react';
import { allowedTopics, reportTopics, queues, nextDeadline } from '../../lib/orders.mjs';
import { Confirm, Tabs, Tag, date, money, text, usePreviewButton } from './desk';
import { dispatchIssues, dispatchStates } from '../../lib/admin-dispatch.mjs';
import { affected, pollWorkspace, retryAfterMs, workspaceMessage } from '../../lib/workspace-status.mjs';
import './orders.css';

const label = value => ({
  ACCEPTED:'Confirmed', REQUESTED:'Kitchen decision', COLLECTED:'Picked up', COLLECTION:'Pickup',
  READY_FOR_PICKUP:'Ready for pickup', DELIVERY:'Delivery', AWAITING_PAYMENT:'Awaiting payment',
}[value] || text(value));
const tone = row => row.alerts.length ? 'red' : ['DELIVERED','COLLECTED'].includes(row.status) ? 'green'
  : ['CANCELLED','RETURNED','NOT_COLLECTED'].includes(row.status) ? 'neutral' : 'blue';
const amount = value => Number.isSafeInteger(value) ? money(value) : 'Unavailable';
const time = stamp => new Date(stamp).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit'}) + ' IST';

const eventTime = stamp => new Date(stamp).toLocaleDateString('en-IN',{
  timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',
}) + ' · ' + time(stamp);

function Report({ row, request, clear, disabled, openSupport, refresh }) {
  const [topic, choose] = useState('');
  const [message, write] = useState('');
  const [preview, show] = useState(null);
  const [error, fail] = useState('');
  const [pending, send] = useState(false);
  const [caseId, complete] = useState('');
  const button = usePreviewButton(preview);
  const controller = useRef(null);
  const draft = useRef(null);
  const [unverified,markUnverified] = useState(false);
  const retryAt = useRef(0);
  useEffect(() => () => controller.current?.abort(), []);
  const available = allowedTopics(row);
  const changed = topic && (!available.includes(topic) || (preview && preview.status !== row.status));
  function submit(event) {
    event.preventDefault();
    if (draft.current?.topic !== topic || draft.current?.message !== message) {
      draft.current = { type:'orders', action:'REPORT', id:row.id, requestId:crypto.randomUUID(), topic, message };
    }
    show({ status:row.status });
    fail('');
  }
  async function confirm() {
    if (controller.current || disabled || (changed && !unverified)) return;
    if (Date.now() < retryAt.current) return fail('The service is busy. Check this report again shortly.');
    const job = new AbortController();
    controller.current = job;
    send(true);
    fail('');
    const response = await request(null, draft.current, job.signal);
    if (job.signal.aborted) return;
    controller.current = null;
    send(false);
    if (response.status === 401) return clear(response.error);
    if (!response.data?.caseId) {
      if (affected(response)) {
        markUnverified(true);
        retryAt.current = Date.now() + (retryAfterMs(response.retryAfter) ?? 0);
        return fail('Report outcome unverified. Check the same report to recover the result without sending a duplicate.');
      }
      markUnverified(false);
      return fail(response.error || 'Could not confirm submission.');
    }
    complete(response.data.caseId);
    refresh();
  }
  if (caseId) return <div className="desk-line review-success" role="status">Internal note recorded.
    <button disabled={disabled} onClick={() => openSupport(caseId)}>Open support case →</button></div>;
  if (!row.canReport) return null;
  if (!topic) return <button className="order-report" disabled={disabled} onClick={() => choose('ORDER')}>Report an exception</button>;
  return <section className="desk-editor">
    {changed && <p role="alert">This order changed. Review the current status and choose an available topic.</p>}
    {error && <p role="alert">{error}</p>}
    <form hidden={!!preview} onSubmit={submit}>
      <label>Report an exception
        <select value={topic} onChange={event => choose(event.target.value)}>
          {!available.includes(topic) && <option value={topic} disabled>Choose another topic</option>}
          {available.map(value => <option key={value} value={value}>{reportTopics[value]}</option>)}
        </select>
      </label>
      <label>Staff only
        <textarea required minLength={10} maxLength={1600} rows={4} value={message} onChange={event => write(event.target.value)}
          placeholder="Describe the issue. Leave out codes, contact details and bank information."/>
      </label>
      <p>Adds a private note to a linked customer case or opens one. Order status and payments stay unchanged.</p>
      <div className="desk-actions">
        <button ref={button} className="primary" disabled={disabled || changed || message.trim().length < 10}>Preview report</button>
        <button type="button" onClick={() => { choose(''); write(''); fail(''); }}>Discard</button>
      </div>
    </form>
    {preview && <Confirm label={unverified ? 'Check report status' : 'Submit report'} busy={pending} onCancel={unverified ? undefined : () => show(null)}
      blocked={(!unverified && !!changed) || disabled} summary={reportTopics[topic]} onSave={confirm}>
      <strong>{row.kitchen} · {row.id}</strong>
      <p>{message}</p><p>Only staff can see this note. No customer reply will be sent.</p>
    </Confirm>}
  </section>;
}

function Bill({ bill }) {
  if (!bill) return null;
  const lines = [
    ['Items',bill.itemsPaise], ['Delivery',bill.deliveryPaise], ['GST',bill.gstPaise],
    ['Platform fee',bill.platformFeePaise], ['Round-off',bill.roundOffPaise],
  ];
  return <section className="desk-ticket order-bill">
    <h3>Bill & earnings</h3>
    {lines.map(([title,value]) => <div key={title} className="desk-line"><span>{title}</span><span>{amount(value)}</span></div>)}
    <strong className="desk-line"><span>Order total</span><span>{amount(bill.totalPaise)}</span></strong>
    <div className="desk-line"><span>Captured</span><span>{amount(bill.paidPaise)}</span></div>
    <div className="desk-line"><span>Refunded</span><span>{amount(bill.refundedPaise)}</span></div>
    <div className="desk-totals">
      {bill.kitchenProjectedPaise != null && <span>Projected kitchen share<strong>{money(bill.kitchenProjectedPaise)}</strong></span>}
      {bill.kitchenPaise != null && <span>Kitchen earnings<strong>{money(bill.kitchenPaise)}</strong></span>}
      {bill.qavooPaise != null && <span>Qavoo share<strong>{money(bill.qavooPaise)}</strong></span>}
    </div>
  </section>;
}

function DeliveryOperation({ dispatch, openSupport, disabled }) {
  return <section className="desk-ticket">
    <div className="desk-line"><h3>{dispatch.operator==='QAVOO' ? 'Qavoo delivery' : dispatch.operator==='KITCHEN' ? 'Kitchen delivery' : 'Pickup incident'}</h3>
      {dispatch.state && <Tag tone={dispatch.state==='ACTIVE' ? 'blue' : 'amber'}>{dispatchStates[dispatch.state]}</Tag>}
    </div>
    <div className="desk-totals">
      {dispatch.assignee && <span>Kitchen assignment<strong>{dispatch.assignee}</strong></span>}
      {dispatch.feePaise != null && ['KITCHEN','QAVOO'].includes(dispatch.operator) && <span>Recorded delivery fee<strong>{money(dispatch.feePaise)}</strong></span>}
      {dispatch.attempts > 0 && <span>Exceptions reported<strong>{dispatch.attempts}</strong></span>}
    </div>
    {dispatch.issue && <p>{dispatchIssues[dispatch.issue]}</p>}
    {dispatch.stageUpdatedAt && <p>Last fulfilment step · {eventTime(dispatch.stageUpdatedAt)}</p>}
    {dispatch.updatedAt && <p>Assignment or incident updated · {eventTime(dispatch.updatedAt)}</p>}
    {dispatch.failedAt && <p>Unfulfilled outcome recorded · {eventTime(dispatch.failedAt)}</p>}
    {dispatch.caseId && <button className="text-button" disabled={disabled} onClick={() => openSupport(dispatch.caseId)}>Open linked Support case →</button>}
  </section>;
}

function Order({ row, now, openSupport, ...props }) {
  const deadline = nextDeadline(row,now);
  return <>
    <div className="desk-line"><h2>{row.kitchen}</h2><Tag tone={tone(row)}>{label(row.status)}</Tag></div>
    <p className="desk-id">{row.id}</p>
    <div className="order-next" data-alert={!!row.alerts.length}>
      {row.alerts.map(item => <strong key={item}>{item}</strong>)}
      <span>{row.next}</span>
      {deadline && <small>{deadline}</small>}
      {row.reason && <p>{row.reason}</p>}
    </div>
    <div className="desk-totals">
      <span>Customer<strong>{row.customer}</strong></span>
      <span>Fulfilment<strong>{label(row.fulfillment)}</strong></span>
      <span>Payment<strong>{label(row.paymentStatus)}</strong></span>
    </div>
    {row.location && <p>{row.location}</p>}
    {row.notes && <p className="desk-note">Order instructions · {row.notes}</p>}
    {row.dispatch && <DeliveryOperation dispatch={row.dispatch} openSupport={openSupport} disabled={props.disabled}/>}
    <Report {...props} row={row} openSupport={openSupport}/>
    <section className="desk-ticket order-clock">
      <h3>Order timing</h3>
      {row.mode && <div className="desk-line"><span>Confirmation</span><b>{label(row.mode)}</b></div>}
      {row.etaMinMinutes != null && row.etaMaxMinutes != null && <div className="desk-line"><span>Original estimate</span><b>{row.etaMinMinutes}–{row.etaMaxMinutes} min</b></div>}
      {[['Checkout',row.createdAt],['Payment deadline',row.paymentUntil],['Paid',row.paidAt],
        ['Customer cancellation cutoff',row.cancelUntil],['Kitchen deadline',row.decisionUntil],['Kitchen decision',row.decidedAt],
        ['Kitchen estimate',row.etaAt],['Refund target',row.refundDueAt]].map(([title,value]) =>
        value && <div className="desk-line" key={title}><span>{title}</span><b>{eventTime(value)}</b></div>)}
      {row.legacy && <p>Older order. Only recorded details are available.</p>}
    </section>
    <section className="desk-ticket">
      <h3>Items</h3>
      {row.items.map((item,index) => <div className="order-item" key={index}>
        <div className="desk-line"><strong>{item.quantity} × {item.name}</strong>
          {item.dietaryType && <Tag>{text(item.dietaryType)}</Tag>}</div>
        {item.unitPaise != null && <div className="desk-line">
          <span>Unit price</span><span>{item.originalPaise > item.unitPaise && <s>{money(item.originalPaise)}</s>} {money(item.unitPaise)}</span>
        </div>}
        {item.originalPaise > item.unitPaise && <p>Discount per item · {money(item.originalPaise - item.unitPaise)}</p>}
        {item.extras.map((extra,i) => <p key={i}>+ {extra.quantity} × {extra.name}{extra.pricePaise != null && ' · ' + money(extra.pricePaise)}</p>)}
        {item.note && <p>Cooking request · {item.note}</p>}
      </div>)}
      {!row.items.length && <p>No item details recorded.</p>}
    </section>
    <Bill bill={row.bill}/>
    {(row.refundStatus || row.payoutStatus || row.dispute || row.references?.length > 0) && <section className="desk-ticket">
      <h3>Transactions & disputes</h3>
      {row.refundStatus && <p>Refund · {label(row.refundStatus)}</p>}
      {row.payoutStatus && <p>Settlement · {label(row.payoutStatus)} {row.payoutId}</p>}
      {row.dispute && <p>Dispute · {label(row.dispute.status)} · {row.dispute.id}</p>}
      {row.references?.map(ref => <p key={ref}>Reference · {ref}</p>)}
    </section>}
    {row.cases && <section className="desk-ticket">
      <h3>Support conversations</h3>
      {row.cases.map(item => <button key={item.id} onClick={() => openSupport(item.id)}>
        {item.title} · {text(item.status)} → <small>{item.id}</small>
      </button>)}
      {!row.cases.length && <p>No linked cases in your view.</p>}
    </section>}
    <h3>Order timeline</h3>
    <ol className="desk-events order-events">
      {row.events.map((event,index) => <li key={index}>
        <strong>{event.label}</strong><br/><small>{eventTime(event.at)}{event.actor && ' · ' + text(event.actor)}</small>
      </li>)}
    </ol>
    {!row.events.length && <p>Timeline unavailable.</p>}
  </>;
}

// A single request runs per refresh loop. Hidden tabs stop polling. A newer
// manual load, session change or navigation invalidates the previous result.
function useQueue(data, request, clear, busy) {
  const [snapshot, replace] = useState(data);
  const [stale, mark] = useState('');
  const [paused, pause] = useState(false);
  const [revision, tick] = useState(0);
  useEffect(() => { replace(data); mark(data.incomplete ? 'Queue data unavailable.' : ''); }, [data]);
  useEffect(() => {
    if (busy || paused) return;
    async function refresh(signal) {
      const result = await request('orders', null, signal);
      if (signal.aborted) return;
      if (result.status === 401) return clear(result.error);
      if (result.status === 403) {
        replace(null);
        mark('Order access changed. Refresh to check your permissions.');
      } else if (result.data?.orders) {
        replace(result.data);
        mark('');
      } else mark(workspaceMessage(result) + ' Order queues show the last confirmed update.');
      return result;
    }
    return pollWorkspace(refresh,15000);
  },[request,busy,paused,clear,data]);
  return { snapshot, stale, paused, pause, revision, refresh:() => tick(v => v + 1) };
}

function Details({ id, snapshot, revision, request, clear, disabled, ...props }) {
  const [detail, show] = useState(null);
  const [error, fail] = useState('');
  useEffect(() => {
    const job = new AbortController();
    request(null,{type:'orders',action:'DETAIL',id},job.signal).then(result => {
      if (job.signal.aborted) return;
      if (result.status === 401) return clear(result.error);
      if (result.data?.order?.id !== id) {
        if ([403,404].includes(result.status)) show(null);
        fail(result.error || 'This order is unavailable. Refresh to retry.');
      } else {
        show(result.data);
        fail('');
      }
    });
    return () => job.abort();
  }, [id, snapshot, revision, request, clear]);
  return <>
    {error && <p role="alert">{error}{detail && ' Showing an earlier snapshot.'}</p>}
    {!detail && !error && <p role="status">Loading order…</p>}
    {detail && <Order row={detail.order} now={detail.now} disabled={disabled || !!error} {...{request,clear}} {...props}/>}
  </>;
}

export function Orders({ data, busy, request, clear, openSupport, target }) {
  const [tab, select] = useState('all');
  const [query, search] = useState('');
  const [kitchen, filter] = useState('');
  const [method, limit] = useState('');
  const [picked, pick] = useState(target?.id || data.orders[0]?.id);
  const [details, show] = useState(!!target);
  const list = useRef(null);
  const record = useRef(null);
  const { snapshot, stale, paused, pause, revision, refresh } = useQueue(data, request, clear, busy);
  const orders = snapshot?.orders || [];
  const kitchens = new Map(orders.map(row => [row.kitchenId,row.kitchen]));
  const choices = queues(orders,query,kitchen,method);
  const { rows, label:heading } = choices[tab];
  const active = rows.find(row => row.id === picked);
  useEffect(() => {
    if (target?.id) { pick(target.id); show(true); }
  },[target]);
  useEffect(() => { if (!picked && rows[0]) pick(rows[0].id); },[picked,rows]);
  function update(set, value) {
    set(value); pick(null); show(false);
  }
  function focus(ref) {
    requestAnimationFrame(() => { ref.current?.focus({preventScroll:true}); ref.current?.scrollIntoView({block:'start'}); });
  }
  if (!snapshot) return <p role="alert">{stale}</p>;
  return <div className="desk orders">
    <div className="desk-line">
      <small><Tag tone={stale || paused ? 'amber' : 'green'}>{paused ? 'Paused' : stale || snapshot.incomplete ? 'Awaiting fresh data' : 'Live'}</Tag>
        {snapshot.now && <> Updated {time(snapshot.now)}</>}</small>
      <button className="text-button" disabled={busy} onClick={() => pause(!paused)}>{paused ? 'Resume' : 'Pause'} live updates</button>
    </div>
    {stale && <p role="alert">{stale}</p>}
    <div className="desk-tools">
      <input type="search" aria-label="Exact order ID, kitchen or reference" placeholder="Exact order ID, kitchen or reference"
        autoComplete="off" maxLength={160} value={query} onChange={event => update(search,event.target.value)}/>
      <select aria-label="Kitchen" value={kitchen} onChange={event => update(filter,event.target.value)}>
        <option value="">All kitchens</option>
        {kitchen && !kitchens.has(kitchen) && <option value={kitchen}>Unavailable kitchen</option>}
        {Array.from(kitchens,([id,name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <select aria-label="Fulfilment" value={method} onChange={event => update(limit,event.target.value)}>
        <option value="">Pickup & delivery</option>
        <option value="COLLECTION">Pickup</option>
        <option value="DELIVERY">Delivery</option>
      </select>
    </div>
    {!snapshot.incomplete && <Tabs label={stale ? 'Order queues · last confirmed counts' : 'Order queues'}
      choices={choices} current={tab} onChange={value => update(select,value)} disabled={busy}/>}
    <div className="desk-columns" data-details={details}>
      <section ref={list} className="desk-directory" tabIndex={-1} aria-label="Order list">
        <h2>{heading} {!snapshot.incomplete && <span>{rows.length}</span>}</h2>
        {rows.map(row => <button key={row.id} disabled={busy} aria-pressed={row.id === picked}
          onClick={() => { pick(row.id); show(true); focus(record); }}>
          <span className="desk-line"><strong>{row.kitchen}</strong><Tag tone={tone(row)}>{label(row.status)}</Tag></span>
          <small>{row.id}</small>
          <span className="desk-line"><span>{label(row.fulfillment)} · {label(row.paymentStatus)}</span>
            {row.totalPaise != null && <b>{money(row.totalPaise)}</b>}</span>
          <small>{date(row.createdAt)}</small>
          {!!row.alerts.length && <span className="order-warning">{row.alerts.join(' · ')}</span>}
          <span className="order-hint">{row.next}</span>
          {nextDeadline(row,snapshot.now) && <small>{nextDeadline(row,snapshot.now)}</small>}
        </button>)}
        {!rows.length && <p className="desk-empty" role="status">{stale || snapshot.incomplete
          ? 'Current order counts are unavailable.' : 'No matching orders in this view.'}</p>}
      </section>
      <article ref={record} className="desk-detail" tabIndex={-1} aria-label="Order details">
        <button className="back-results" onClick={() => { show(false); focus(list); }}>← Back to orders</button>
        <div>
          {(active || (details && picked)) ? <Details key={picked} id={picked} disabled={busy}
            {...{ snapshot, revision, refresh, request, clear, openSupport }}/> :
            <p role="status">{picked ? 'This order is no longer in this view. Select another order or change the filters.' : 'Select an order to view its details.'}</p>}
        </div>
      </article>
    </div>
  </div>;
}
