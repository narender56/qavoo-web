import { useHosted, FinanceMode } from './environment';
import { useEffect, useRef, useState } from 'react';
import { financeMoney as money, toPaise } from '../../lib/finance.mjs';
import { actionsFor, needsReason, payoutBlock, requiresEvidence } from '../../lib/settlements.mjs';
import { date, Split, Tag, text } from './desk';
import { FinanceAction } from './finance';
import './settlements.css';

const actionNames = {
  APPROVE:'Approve', VOID:'Void request', SUBMIT:'Record submission', CONFIRM:'Confirm outcome',
  FAIL:'Record failure', RETURN:'Record return', UNKNOWN:'Mark outcome unknown', ACKNOWLEDGE:'Record acknowledgement',
};
const stages = {
  DRAFT:'Awaiting approval', APPROVED:'Approved', SUBMITTED:'Submitted', UNKNOWN:'Outcome unknown',
  CONFIRMED:'Confirmed', ACKNOWLEDGED:'Acknowledged', FAILED:'Failed', RETURNED:'Returned',
  VOID:'Voided', OFFSET_ONLY:'Offset only',
};
const hints = {
  APPROVE:'An independent approval authorizes the next step. It does not record payment.',
  VOID:'Release the reservation and keep the original request in the history.',
  SUBMIT:'Record the attempt. This action does not move funds. Confirmation and bank matching are separate steps.',
  UNKNOWN:'Keep the reservation in place. Check the original attempt before taking further action.',
  CONFIRM:'Record the provider’s outcome against this reference. Bank matching is separate.',
  FAIL:'Use only a definitive provider failure. For uncertain results, keep the original attempt open.',
  RETURN:'Record the full transfer as returned. Its cash value carries forward to a future cycle.',
  ACKNOWLEDGE:'Record acknowledgement from the provider. Bank credit remains unconfirmed.',
};
const referenceFor = row => row.transferReference || row.reference;
const referencePattern = '[A-Za-z0-9](?:[A-Za-z0-9._]|/|-){0,79}';
const payoutPattern = '[A-Za-z0-9](?:[A-Za-z0-9._:]|/|-){2,119}';
const method = value => ({BANK:'Bank',UPI:'UPI',DEMO_BANK:'Demo bank',DEMO_UPI:'Demo UPI'})[value] ?? 'Unknown';
const kitchen = desk => desk.kitchens.find(item => item.id === desk.kitchenId)?.name;
function Status({ status }) {
  const tone = ['RETURNED','FAILED'].includes(status) ? 'red' : ['CONFIRMED','OFFSET_ONLY'].includes(status) ? 'green'
    : ['UNKNOWN','DRAFT'].includes(status) ? 'amber' : 'blue';
  return <Tag tone={tone}>{stages[status] || text(status)}</Tag>;
}

function Pairs({ rows }) {
  return <dl className="settle-pairs">
    {rows.filter(([,value]) => value != null && value !== '').map(([key,value]) =>
      <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function Reason({ payout }) {
  return <label>Reason<textarea name="reason" placeholder="Summarize your evidence. Omit private account information."
    rows={3} minLength={payout ? 10 : 3} maxLength={payout ? 300 : 500} required/></label>;
}
function Evidence({ payout }) {
  return <label>Evidence reference<input name="evidenceId" required maxLength={payout ? 120 : 80}
    pattern={payout ? payoutPattern : referencePattern} placeholder="Unique receipt ID"/></label>;
}

function Destination({ desk, ...props }) {
  const [bank, setBank] = useState(true);
  const hosted = useHosted();
  const bankMethod = hosted ? 'BANK' : 'DEMO_BANK';
  const upiMethod = hosted ? 'UPI' : 'DEMO_UPI';
  const old = desk.preview.destination;
  return <FinanceAction {...props} prompt="Preview destination" confirmLabel="Verify destination"
    prepare={form => ({ resource:'PAYOUT', action:'DESTINATION', version:old?.revision ?? 0,
      method:form.method, masked:bank ? '•••• ' + form.lastFour : hosted ? '***@' + form.handle : '***@demo', reason:form.reason.trim().replaceAll('\n',' ') })}
    form={<>
      <label>Payout method<select name="method" value={bank ? bankMethod : upiMethod} onChange={event => setBank(event.target.value === bankMethod)}>
        <option value={bankMethod}>{method(bankMethod)}</option><option value={upiMethod}>{method(upiMethod)}</option>
      </select></label>
      {bank ? <label>Last four digits<input name="lastFour" pattern="[0-9]{4}" maxLength={4} inputMode="numeric" placeholder="1234" required/></label>
        : hosted ? <label>UPI provider suffix after @<input name="handle" pattern="[A-Za-z0-9]{2,20}" maxLength={20} required/></label> : <p>Demo handle · ***@demo</p>}
      <Reason payout/>
    </>}
    details={row => <><p>{kitchen(desk)}</p><p>{old?.masked || 'Unset'} → {method(row.method)} · {row.masked}</p>
      <p>{row.reason}</p><p>This updates the destination revision. Recheck any existing drafts.</p></>}>
    <h4>Verify a payout destination</h4>
    <p>{hosted ? 'Use only masked details from the verified provider record.' : 'Use invented digits only. Never enter real bank or UPI details.'}</p>
  </FinanceAction>;
}

function Preview({ desk, busy, save, editor, edit, close }) {
  const {preview:p, schedule:s, can} = desk;
  const block = payoutBlock(p,s);
  const localCutoff = new Date(p.cutoffAt).toLocaleString('en-IN',{timeZone:p.timeZone,dateStyle:'medium',timeStyle:'short'});
  const prepared = desk.payouts.find(row => row.cycle === p.cycle && !['FAILED','VOID'].includes(row.status));
  const totals = prepared || p;
  const metrics = [
    [prepared ? 'Batch amount' : 'Net transfer',money(totals.totalPaise)],
    [prepared ? 'Included orders' : 'Eligible orders',totals.orderCount],
    ['Gross including returns',money(totals.totalPaise + totals.offsetPaise)],
    ['Offsets applied',money(totals.offsetPaise)],['Returned credit',money(totals.returnedCreditPaise)],
    ['Outstanding debit',money(p.outstandingDebitPaise)],
  ];
  return <section className="finance-panel">
    <div className="finance-heading">
      <div><h3>Monthly payout · {p.cycle}</h3><p>Cutoff {localCutoff} · {p.timeZone}</p></div>
      <Tag tone={s.status === 'DUE' ? 'blue' : 'green'}>{text(s.status)}</Tag>
    </div>
    <div className="finance-metrics">
      {metrics.map(([key,value],i) => <div key={key} className="finance-metric" data-main={i === 0}><span>{key}</span><strong>{value}</strong></div>)}
    </div>
    <p>Eligibility is checked on the first day of each month. Orders that qualify after cutoff carry forward.</p>
    {!prepared && !!p.eligibleOrders?.length && <details className="desk-history"><summary>Eligible orders · {p.eligibleOrders.length}</summary>
      {p.eligibleOrders.map(item => <div className="desk-line" key={item.orderId}>
        <span>{item.orderId}</span><b>{money(item.payablePaise)}</b>
      </div>)}
    </details>}
    {!!p.missingHandoffCount && <p className="finance-note">{p.missingHandoffCount} excluded · Handoff verification missing.</p>}
    {p.outstandingDebitPaise > 0 && <p className="finance-note">Review the outstanding kitchen debit before approving. Recoveries reduce future payouts.</p>}
    {block && <p className="finance-note">{block}</p>}
    <div className="desk-line">
      <div><strong>Destination</strong>
        <p>{p.destination ? method(p.destination.method) + ' · ' + p.destination.masked + ' · v' + p.destination.revision : 'Awaiting verification'}</p>
        {p.destination?.verifiedAt && <small>Verified {date(p.destination.verifiedAt)}</small>}
      </div>
      <div className="desk-actions">
        {can.destination && <button disabled={busy || !!editor} onClick={() => edit('destination')}>{p.destination ? 'Change destination' : 'Verify destination'}</button>}
        {can.prepare && <button disabled={busy || !!editor || !!block} className="primary" onClick={() => edit('prepare')}>Prepare payout</button>}
      </div>
    </div>
    {editor === 'destination' && can.destination && <Destination {...{desk,busy,save}} onClose={close}/>}
    {editor === 'prepare' && can.prepare && !block && <FinanceAction {...{busy,save}} onClose={close}
      prompt="Preview payout" confirmLabel="Create payout draft"
      prepare={() => ({resource:'PAYOUT',action:'PREPARE',cycle:p.cycle,expectedTotalPaise:p.totalPaise,
        expectedOrderCount:p.orderCount,expectedDestinationVersion:p.destination.revision})}
      details={() => <><strong>{kitchen(desk)} · {p.cycle}</strong>
        <p>{p.orderCount} {p.orderCount === 1 ? 'order' : 'orders'} · {money(p.totalPaise)} · {p.destination.masked}</p>
        <p>The draft reserves eligible balances. A different employee must approve it.</p></>}>
      <h4>Prepare this cycle</h4><p>Review the cutoff and offsets above before reserving this batch.</p>
    </FinanceAction>}
  </section>;
}

// Only look up an exact order through the existing access-checked detail route.
// Switching the ID or kitchen invalidates the response, even if it arrives late.
function RefundForm({ desk, request, clear, orderAccess, ...props }) {
  const [orderId, setOrder] = useState('');
  const [order, show] = useState(null);
  const [lookup, update] = useState('');
  const job = useRef(null);
  useEffect(() => () => job.current?.abort(), []);
  function change(value) {
    job.current?.abort(); setOrder(value); show(null); update('');
  }
  async function check() {
    const controller = new AbortController();
    job.current = controller;
    update('Checking…');
    const result = await request(null,{type:'orders',action:'DETAIL',id:orderId.trim()},controller.signal);
    if (controller.signal.aborted) return;
    if (result.status === 401) return clear(result.error);
    const row = result.data?.order;
    if (!row || row.kitchenId !== desk.kitchenId || row.id !== orderId.trim()) return update('Could not verify an order in this kitchen.');
    show(row); update('');
  }
  return <FinanceAction {...props} prompt="Preview request" confirmLabel="Create request"
    prepare={form => {
      const amountPaise = toPaise(form.amount);
      if (!amountPaise || !form.orderId.trim() || form.reason.trim().length < 3) return null;
      return {resource:'REFUND',action:'PREPARE',kind:form.kind,orderId:form.orderId.trim(),amountPaise,
        evidenceId:form.evidenceId,reason:form.reason.trim()};
    }}
    form={<>
      <label>Request type<select name="kind"><option value="REFUND">Manual refund</option><option value="CHARGEBACK">Chargeback</option></select></label>
      <label>Order ID<input name="orderId" autoComplete="off" maxLength={120} value={orderId} onChange={event => change(event.target.value)} required/></label>
      {orderAccess(desk.kitchenId) && <button type="button" onClick={check} disabled={!orderId.trim() || lookup === 'Checking…'}>Check order</button>}
      {lookup && <p role="status">{lookup}</p>}
      {order && <p role="status">{order.kitchen} · {text(order.status)} · {text(order.paymentStatus)}
        {order.bill && ' · Captured ' + money(order.bill.paidPaise) + ' · Refunded ' + money(order.bill.refundedPaise)}</p>}
      <label>Amount (₹)<input name="amount" inputMode="decimal" maxLength={16} required placeholder="0.00"/></label>
      <Evidence/><Reason/>
    </>}
    details={row => <><strong>{text(row.kind)} · {money(row.amountPaise)}</strong>
      <p>{kitchen(desk)} · Order {row.orderId}</p><p>{row.reason} · {row.evidenceId}</p>
      <p>The remaining captured amount is checked before reserving funds. A second employee must approve the request.</p></>}>
    <h4>Manual recovery request</h4>
    <p>Use a refund for an approved customer adjustment or a chargeback for a bank reversal. Check existing recoveries first.</p>
  </FinanceAction>;
}

function Transition({ action, payout, row, desk, ...props }) {
  const evidence = requiresEvidence(payout,action);
  const reason = needsReason(payout,action);
  const amount = payout ? row.totalPaise : row.amountPaise;
  const submission = useHosted() && payout && action === 'SUBMIT' && amount > 0;
  const label = action === 'SUBMIT' && !amount ? 'Apply offsets' : action === 'SUBMIT' && row.status === 'FAILED'
    ? 'Retry failed refund' : actionNames[action];
  const explanation = action === 'SUBMIT' && !amount
    ? 'Settle the eligible balance using only offsets. No transfer will be created.' : hints[action];
  const transfer = referenceFor(row);
  return <FinanceAction {...props} prompt="Preview action" confirmLabel={label}
    invalid="Verify the exact amount, reference and event time against the provider record."
    prepare={form => {
      const fields = {resource:payout ? 'PAYOUT' : 'REFUND', action, id:row.id,version:row.version};
      if (submission) fields.reference = form.reference.trim();
      if (reason) fields.reason = payout ? form.reason.trim().replaceAll('\n',' ') : form.reason;
      if (evidence) {
        if (toPaise(form.amount) !== amount) return null;
        const reference = action === 'RETURN' ? form.reference.trim() : transfer;
        if (!reference || (action === 'RETURN' && reference === transfer)) return null;
        Object.assign(fields,{amountPaise:amount,reference,evidenceId:form.evidenceId});
        if (payout) {
          const occurred = new Date(form.occurred + 'Z');
          if (!Number.isFinite(occurred.valueOf())) return null;
          fields.occurredAt = occurred.toISOString();
        }
      }
      return fields;
    }}
    form={<>
      {submission && <label>Provider transfer reference<input name="reference" pattern={payoutPattern} maxLength={120} required/></label>}
      {evidence && <>
        {action === 'RETURN' && <label>New return reference<input name="reference" pattern={payoutPattern} maxLength={120} required/></label>}
        <label>Amount on evidence (₹)<input name="amount" inputMode="decimal" maxLength={16} placeholder="Exact amount" required/></label>
        <Evidence payout={payout}/>
        {payout && <label>Provider event time (UTC)<input name="occurred" type="datetime-local" step="any"
          defaultValue={desk.now.slice(0,-1)} required/></label>}
      </>}
      {reason && <Reason payout={payout}/>}
    </>}
    details={fields => <><strong>{kitchen(desk)} · {money(amount)}</strong><p>{row.id}</p>
      <p>{explanation}</p><Pairs rows={[
        ['Destination',row.destination?.masked], ['Order',row.orderId], ['Original reference',submission ? fields.reference : transfer],
        ['Return reference',action === 'RETURN' ? fields.reference : null], ['Evidence',fields.evidenceId],
        ['Event time (UTC)',fields.occurredAt], ['Reason',fields.reason],
      ]}/></>}>
    <h4>{label} · {money(amount)}</h4><p>{explanation}</p>
    {evidence && <p>Original attempt · {transfer}</p>}
  </FinanceAction>;
}

function Statement({ data }) {
  if (!data) return null;
  return <details className="desk-history"><summary>Previous month statement · {data.period}</summary>
    <Pairs rows={[
      ['Opening balance',money(data.openingPaise)],['Earnings',money(data.earningsPaise)],
      ['Refunds',money(-data.refundsPaise)],['Transfers',money(-data.transfersPaise)],['Returns',money(data.returnsPaise)],
      ['Adjustments',money(data.adjustmentsPaise)],['Closing balance',money(data.closingPaise)],
      ['Held within balance',money(data.heldPaise)],
    ]}/>
    {data.closingPaise < 0 && <p className="finance-note">Negative closing balance. Review outstanding recovery before approving.</p>}
  </details>;
}

function Batch({ row, open }) {
  return <>
    <Pairs rows={[
      ['Monthly cutoff',date(row.cutoffAt)],['Kitchen time zone',row.timeZone],
      ['Destination',row.destination && method(row.destination.method) + ' · ' + row.destination.masked + ' · v' + row.destination.revision],
      ['Order count',row.orderCount],['Gross including returns',money(row.totalPaise + row.offsetPaise)],
      ['Offsets',money(row.offsetPaise)], ['Return credit',money(row.returnedCreditPaise)],
      ['Net transfer',money(row.totalPaise)],
    ]}/>
    <Statement data={row.statement}/>
    <details className="desk-history"><summary>Orders & offsets</summary>
      {row.entries.map(item => <div key={item.orderId}>
        {item.mealName && <strong>{item.quantity} × {item.mealName}</strong>}{open(item.orderId)}
        <Pairs rows={[
          ['Payment date',item.paidAt && date(item.paidAt)],['Captured',money(item.capturedPaise)],['Item sales',money(item.itemsPaise)],
          ['Delivery',money(item.deliveryPaise)],['GST',money(item.gstPaise)],['Platform',money(item.platformPaise)],
          ['Kitchen refund share',money(item.kitchenRefundPaise)],['Kitchen round-off',money(item.kitchenRoundOffPaise)],
          ['Payable',money(item.payablePaise)],
        ]}/>
      </div>)}
      {row.offsets.map(item => <div key={item.disputeId}><strong>Recovery · {money(item.amountPaise)}</strong><p>{item.disputeId}</p></div>)}
      {row.returnCredits?.map(item => <div key={item.sourceBatchId}><strong>Returned credit · {money(item.amountPaise)}</strong><p>{item.sourceBatchId}</p></div>)}
      {!row.entries.length && !row.offsets.length && !row.returnCredits?.length && <p>No order entries or offsets.</p>}
    </details>
  </>;
}

function Recovery({ row, open, now }) {
  const overdue = row.targetAt && Date.parse(row.targetAt) < Date.parse(now) && ['ACKNOWLEDGED','UNKNOWN'].includes(row.status);
  return <>
    {open(row.orderId)}
    <p>{row.reason}</p>
    <Pairs rows={[
      ['Evidence',row.evidenceId],['Captured',money(row.capturedPaise)],['Prior recoveries',money(row.previousPaise)],
      ['Request amount',money(row.amountPaise)],['Remaining at this step',money(row.remainingPaise)],
      ['Kitchen allocation',money(row.kitchenPaise)],['GST allocation',money(row.gstPaise)],['Platform allocation',money(row.platformPaise)],
      ['Acknowledged',row.acknowledgedAt && date(row.acknowledgedAt)],['72-hour target',row.targetAt && date(row.targetAt)],
    ]}/>
    {row.targetAt && <p className={overdue ? 'finance-note' : undefined}>
      {overdue && 'Target passed. Check provider status. '}The target starts at provider acknowledgement. Bank credit can take longer.</p>}
    {row.kind === 'CHARGEBACK' && <p>Confirm the bank reversal directly against evidence. No refund should be sent for the same amount.</p>}
  </>;
}

function Match({ label, reference, matchedAt, bankReference, openBankMatch, disabled }) {
  if (!reference) return null;
  return <div className="settle-match">
    <strong>{label}</strong>
    <p>{reference}</p>
    {matchedAt ? <p>Bank matched · {date(matchedAt)} {bankReference}</p>
      : <button disabled={disabled} onClick={() => openBankMatch(reference)}>View in reconciliation →</button>}
  </div>;
}

function Detail({ row, desk, payout, openOrder, orderAccess, openBankMatch, save, busy }) {
  const [action, choose] = useState('');
  const actions = actionsFor(row,desk,payout);
  const reference = referenceFor(row);
  const confirmed = ['CONFIRMED','RETURNED'].includes(row.status);
  const open = id => orderAccess(desk.kitchenId)
    ? <button className="text-button" disabled={busy} onClick={() => openOrder(id)}>Open order {id} →</button> : <p>Order · {id}</p>;
  return <>
    <div className="desk-line">
      <h3>{payout ? 'Payout · ' + row.cycle : text(row.kind)}</h3>
      <Status status={row.status}/>
    </div>
    <h2>{money(payout ? row.totalPaise : row.amountPaise)}</h2>
    <p className="desk-id">{row.id}</p>
    {row.status === 'UNKNOWN' && <p className="finance-note">Check the existing attempt with the provider. A new submission is blocked.</p>}
    {row.status === 'FAILED' && <p className="finance-note">{payout
      ? 'This batch released its reservations. Check the destination and current eligibility before preparing a replacement.'
      : 'Check the failed attempt before retrying. The reserved amount remains unavailable until retry or void.'}</p>}
    {row.status === 'RETURNED' && <p className="finance-note">The transfer was returned. Credit carries forward to a future batch.</p>}
    {payout ? <Batch row={row} open={open}/> : <Recovery row={row} open={open} now={desk.now}/>}
    <Pairs rows={[['Prepared by',desk.staffNames?.[row.preparedBy] || row.preparedBy],['Approved by',desk.staffNames?.[row.approvedBy] || row.approvedBy],['Attempt reference',!confirmed && reference]]}/>
    {row.status === 'DRAFT' && row.preparedBy === desk.actorId && <p className="finance-note">Another employee must approve your draft.</p>}
    {payout && ['DRAFT','APPROVED'].includes(row.status) &&
      (desk.preview.payoutHold || desk.preview.destination?.revision !== row.destination?.revision) &&
      <p className="finance-note">Check the payout hold and current destination before continuing.</p>}
    {confirmed && <Match label={payout ? 'Payout reference' : 'Recovery reference'} {...{reference,openBankMatch}}
      matchedAt={row.bankMatchedAt} bankReference={row.bankReference} disabled={busy}/>}
    {row.status === 'RETURNED' && <Match label="Return reference" reference={row.returnReference}
      matchedAt={row.returnMatchedAt} bankReference={row.returnBankReference} openBankMatch={openBankMatch} disabled={busy}/>}
    {action && actions.includes(action)
      ? <Transition {...{row,payout,desk,action,save,busy}} onClose={() => choose('')}/>
      : <div className="desk-actions">
        {actions.map(key => <button key={key} disabled={busy} className={key === 'VOID' || key === 'FAIL' ? 'negative' : undefined}
          onClick={() => choose(key)}>{key === 'SUBMIT' && !row.totalPaise && payout ? 'Apply offsets' :
            key === 'SUBMIT' && row.status === 'FAILED' ? 'Retry failed refund' : actionNames[key]}</button>)}
      </div>}
    <details className="desk-history"><summary>Activity · {row.events.length}</summary>
      <ol className="desk-events">{row.events.slice().reverse().map((event,index) => <li key={index}>
        <strong>{text(event.action)} · {stages[event.status] || text(event.status)}</strong>
        <p>{date(event.at)} · {desk.staffNames?.[event.actorId] || event.actorId}</p>
        <Pairs rows={[['Reference',event.reference],['Evidence',event.evidenceId],['Event time',event.occurredAt && date(event.occurredAt)],
          ['Amount',event.amountPaise != null ? money(event.amountPaise) : null],['Reason',event.reason]]}/>
      </li>)}</ol>
    </details>
  </>;
}

function History({ desk, payout, target, clearTarget, busy, ...props }) {
  const [query, search] = useState('');
  const [status, filter] = useState('');
  useEffect(() => { if (target) { search(''); filter(''); } },[target]);
  const records = payout ? desk.payouts : desk.refunds;
  const needle = query.trim().toLowerCase();
  const rows = records.filter(row => (!status || row.status === status) &&
    [row.id, row.orderId, row.transferReference, row.reference, row.returnReference, row.evidenceId, row.cycle,
      ...row.entries?.map(entry => entry.orderId) || []].some(value => value?.toLowerCase().includes(needle)));
  return <>
    <div className="desk-tools">
      <input type="search" autoComplete="off" disabled={busy} placeholder="Search order, request or reference" aria-label="Search settlement history"
        value={query} onChange={event => { search(event.target.value); clearTarget(); }}/>
      <select aria-label="Filter by status" value={status} disabled={busy} onChange={event => { filter(event.target.value); clearTarget(); }}>
        <option value="">All statuses</option>
        {Array.from(new Set(records.map(row => row.status)),key => <option key={key} value={key}>{stages[key] || text(key)}</option>)}
      </select>
    </div>
    <Split key={target || 'records'} rows={rows} target={target} busy={busy} label={payout ? 'Payout history' : 'Refunds & chargebacks'}
      empty={records.length ? 'No matching records.' : 'No requests for this kitchen yet.'}
      renderItem={row => <>
        <span className="desk-line"><strong>{money(payout ? row.totalPaise : row.amountPaise)}</strong><Status status={row.status}/></span>
        <span>{payout ? row.cycle + ' · ' + row.orderCount + (row.orderCount === 1 ? ' order' : ' orders') : text(row.kind) + ' · ' + row.orderId}</span>
        <small>{row.id}</small>
        {row.bankMatchedAt && <small>Matched {date(row.bankMatchedAt)}</small>}
      </>}>
      {row => <Detail {...{row,desk,payout,busy}} {...props}/>}
    </Split>
  </>;
}

export function Settlements({ data, busy, request, clear, orderAccess, ...links }) {
  const [desk, show] = useState(data);
  const [payout, switchTo] = useState(true);
  const [editor, edit] = useState('');
  const [target, focus] = useState(null);
  const [working, setWorking] = useState(false);
  const [notice, note] = useState('');
  const [error, fail] = useState('');
  const job = useRef(null);
  const result = useRef(null);
  useEffect(() => () => job.current?.abort(), []);
  function close() { edit(''); }
  function changeTab(next) {
    close(); switchTo(next); focus(null); note('');
  }
  async function run(fields) {
    if (job.current) return {error:'Wait for the current request.'};
    const controller = new AbortController();
    job.current = controller;
    setWorking(true); note('');
    const post = input => request(null,{type:'settlements',...input},controller.signal);
    const interrupted = {error:'The request was interrupted.'};
    try {
      const writing = fields.action !== 'DESK';
      let saved;
      if (writing) {
        const response = await post(fields);
        if (controller.signal.aborted) return interrupted;
        if (response.status === 401) { clear(response.error); return interrupted; }
        if (response.status === 403) { show(null); fail(response.error); return interrupted; }
        if (!response.data?.id) return {error:response.error || 'Outcome unverified. Retry the same request to check it.'};
        saved = response.data.id;
        close();
      }
      const response = await post({action:'DESK', kitchenId:fields.kitchenId});
      if (controller.signal.aborted) return interrupted;
      if (response.status === 401) { clear(response.error); return interrupted; }
      if (!response.data?.kitchens || (fields.kitchenId && fields.kitchenId !== response.data.kitchenId)) {
        if (response.status === 403) show(null);
        fail((writing ? 'Change recorded. ' : '') + (response.error || 'Refresh the settlement desk.'));
        return interrupted;
      }
      fail(''); close();
      show(response.data);
      focus(writing && fields.action !== 'DESTINATION' ? saved : null);
      if (writing) {
        note('Settlement updated.');
        requestAnimationFrame(() => result.current?.focus());
      }
      return {id:saved};
    } finally {
      if (!controller.signal.aborted) { job.current = null; setWorking(false); }
    }
  }
  const load = kitchenId => run({action:'DESK',kitchenId});
  const save = body => run({...body,kitchenId:desk.kitchenId});
  const blocked = working || busy;
  return <div className="desk finance settlements" aria-busy={working}>
    <section className="finance-toolbar">
      <div className="finance-heading">
        <div><p className="finance-eyebrow"><FinanceMode/></p>
          <h2>{desk?.kitchenId ? kitchen(desk) : 'Kitchen settlements'}</h2>
          {desk?.now && <small>Updated {date(desk.now)}</small>}
        </div>
        <button disabled={blocked} onClick={() => load(desk?.kitchenId || undefined)}>{working ? 'Updating…' : 'Refresh settlements'}</button>
      </div>
      {desk?.kitchens.length > 0 && <label>Kitchen<select value={desk.kitchenId} disabled={blocked}
        onChange={event => load(event.target.value)}>
        {desk.kitchens.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>}
    </section>
    {error && <p role="alert">{error}{desk && ' Showing the last confirmed settlement records.'}</p>}
    {notice && <p className="review-success" role="status" tabIndex={-1} ref={result}>{notice}</p>}
    {desk && !desk.kitchenId && <p className="desk-empty">No kitchens are available within your access.</p>}
    {desk?.kitchenId && <div className="finance-content" key={desk.kitchenId}>
      <nav className="finance-nav" aria-label="Settlement views">
        <button disabled={blocked} aria-current={payout ? 'page' : undefined} onClick={() => changeTab(true)}>Payouts</button>
        <button disabled={blocked} aria-current={!payout ? 'page' : undefined} onClick={() => changeTab(false)}>Refunds & chargebacks</button>
      </nav>
      {payout ? <Preview {...{desk,save,editor,edit,close}} busy={blocked || !!error}/> : <section className="finance-panel">
        <div className="finance-heading">
          <div><h3>Manual recoveries</h3><p>Use a verified paid order after its cancellation window closes. Track routine cancellation refunds in Orders.</p></div>
          {desk.can.prepare && <button className="primary" disabled={blocked || !!editor} onClick={() => edit('refund')}>New refund or chargeback</button>}
        </div>
        {editor === 'refund' && desk.can.prepare && <RefundForm {...{desk,save,request,clear,orderAccess}} busy={blocked} onClose={close}/>}
      </section>}
      <History key={payout ? 'p' : 'r'} {...{desk,payout,target,save,orderAccess}} {...links}
        busy={blocked || !!editor || !!error} clearTarget={() => focus(null)}/>
    </div>}
  </div>;
}
