import { FinanceMode } from './environment';
import { useEffect, useId, useRef, useState } from 'react';
import { downloadFinance } from '../../lib/finance-export.mjs';
import { financeDay, financeMoney, financeRange, moveFinancePeriod, periods, toPaise, validFinanceDay } from '../../lib/finance.mjs';
import { Confirm, date, Tag, text, usePreviewButton } from './desk';
import './finance.css';

const reportKeys = [
  ['captured', 'Order payments captured', 'By capture date'],
  ['completed', 'Completed order value', 'Gross value by handoff date'],
  ['refunds', 'Order refunds confirmed', 'By refund event date'],
  ['gst', 'Net GST allocation', 'After recorded reversals'],
  ['kitchen', 'Net kitchen earnings', 'After recorded reversals'],
  ['revenue', 'Net order fee revenue', 'Fees and recorded reversals'],
  ['expenses', 'Approved expenses', 'By approval or reversal date'],
  ['profit', 'Operating result', 'Order fees plus net setup revenue less approved expenses'],
  ['cash', 'Net reconciled cash', 'Matched movements only'],
  ['unallocated', 'Unallocated amount', 'Recorded amounts without a verified split'],
];
const expenseActions = {
  REVIEW: ['Review expense', 'Record that the receipt and purpose were reviewed. Approval is still required.'],
  APPROVE: ['Approve expense', 'Recognise this expense in the current reporting period. Approval does not record payment.'],
  REJECT: ['Reject expense', 'Record why this expense cannot be approved. No payment is recorded.'],
  REVERSE: ['Reverse expense', 'Reverse this unpaid expense with a new journal entry. The original approval stays in the history.'],
  PAY: ['Record payment', 'Record a payment reference. This does not transfer money or mark it reconciled.'],
};
const referencePattern = '[A-Za-z0-9](?:[A-Za-z0-9._]|/|-){0,79}';
const actionLabel = (label, blocked) => blocked ? 'Updating…' : label;
const accountName = value => String(value).split('_').map(word => word === 'GST' ? word : text(word)).join(' ');

function Currency({ value }) {
  return Number.isSafeInteger(value) ? <span className="finance-money">{financeMoney(value)}</span> :
    <span className="finance-unknown">Unavailable</span>;
}

function FinanceTable({ label, variant, children }) {
  const hint = useId();
  return <div className="finance-table-space">
    <p className="finance-scroll-hint" id={hint}>Scroll sideways if needed to see every column.</p>
    <div className="finance-table-wrap" tabIndex={0} role="region" aria-label={label} aria-describedby={hint}>
      <table className={'finance-table finance-' + variant}>{children}</table>
    </div>
  </div>;
}

export function FinanceAction({ children, form, confirmLabel, prompt, details, prepare, save, busy, onClose, invalid = 'Check the amount and required fields.' }) {
  const [preview, present] = useState(null);
  const [error, fail] = useState('');
  const draft = useRef(null);
  const trigger = usePreviewButton(preview);
  function submit(event) {
    event.preventDefault();
    const body = prepare(Object.fromEntries(new FormData(event.currentTarget)));
    if (!body) return fail(invalid);
    const fingerprint = JSON.stringify(body);
    if (draft.current?.fingerprint !== fingerprint) {
      draft.current = { ...body, requestId:crypto.randomUUID(), fingerprint };
    }
    fail('');
    present(body);
  }
  async function confirm() {
    const { fingerprint, ...body } = draft.current;
    const response = await save(body);
    if (response.error) fail(response.error);
    else onClose();
  }
  return <section className="desk-editor finance-editor">
    {children}
    {error && <p role="alert">{error}</p>}
    <form hidden={!!preview} onSubmit={submit}>
      <fieldset disabled={busy}>{form}</fieldset>
      <div className="desk-actions">
        <button ref={trigger} className="primary" disabled={busy}>{prompt}</button>
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </form>
    {preview && <Confirm label={confirmLabel} busy={busy} summary={confirmLabel + '?'} onCancel={() => present(null)} onSave={confirm}>
      {details(preview)}
    </Confirm>}
  </section>;
}

function FinanceToolbar({ report, filters, busy, load, onExport, canExport }) {
  const previous = moveFinancePeriod(report.start, report.period, -1);
  const next = moveFinancePeriod(report.start, report.period, 1);
  const kitchen = filters.kitchenId;
  const kitchens = report.kitchens || [];
  function change(values) { load({ ...filters, ...values }); }
  return <section className="finance-toolbar" aria-label="Report filters">
    <div className="finance-heading">
      <div><p className="finance-eyebrow">{report.scope}</p><h2>{financeRange(report)}</h2>
        <p>Indian rupees · <FinanceMode/> · Updated {date(report.now)}</p>
      </div>
      <div className="desk-actions">
        {canExport && <>
          <button type="button" disabled={busy} onClick={() => onExport('CSV')}>Download CSV</button>
          <button type="button" disabled={busy} onClick={() => onExport('PDF')}>Print PDF</button>
        </>}
        <button type="button" disabled={busy} onClick={() => load(filters)}>{actionLabel('Refresh report',busy)}</button>
      </div>
    </div>
    <div className="finance-filters">
      <label>Period<select value={filters.period} disabled={busy} onChange={event => change({ period:event.target.value })}>
        {Object.entries(periods).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Report date<input type="date" value={filters.date} max={report.today} disabled={busy}
        onChange={event => { if (validFinanceDay(event.target.value)) change({ date:event.target.value }); }}/></label>
      <label>Kitchen<select value={kitchen} disabled={busy || !kitchens.length} onChange={event => change({ kitchenId:event.target.value })}>
        <option value="">All available kitchens</option>
        {kitchens.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <div className="finance-step">
        <button type="button" aria-label="Previous period" disabled={busy || !previous} onClick={() => change({ date:previous })}>← Previous</button>
        <button type="button" aria-label="Next period" disabled={busy || !next || next > report.today} onClick={() => change({ date:next })}>Next →</button>
      </div>
    </div>
  </section>;
}

function Forecast() {
  const [orders, setOrders] = useState('100');
  const [days, setDays] = useState('30');
  const [fee, setFee] = useState('5');
  const [cost, setCost] = useState('0');
  const valid = /^\d+$/.test(orders) && /^[1-9]\d*$/.test(days);
  const gross = toPaise(fee) === null || !valid ? null : Number(orders) * Number(days) * toPaise(fee);
  const contribution = gross === null || toPaise(cost) === null ? null : gross - Number(days) * toPaise(cost);
  return <details className="finance-panel">
    <summary>Revenue scenario</summary>
    <p>Planning estimate only. These figures are separate from posted finance records.</p>
    <div className="finance-filters">
      <label>Completed orders per day<input type="number" min={0} step={1} value={orders}
        onChange={event => setOrders(event.target.value)}/></label>
      <label>Days<input type="number" min={1} step={1} value={days}
        onChange={event => setDays(event.target.value)}/></label>
      <label>Platform fee (₹)<input inputMode="decimal" value={fee} onChange={event => setFee(event.target.value)}/></label>
      <label>Daily costs (₹)<input inputMode="decimal" value={cost} onChange={event => setCost(event.target.value)}/></label>
    </div>
    <div className="finance-result">
      <p>Estimated fee income <strong><Currency value={gross >= 0 ? gross : null}/></strong></p>
      <p>After entered costs <strong><Currency value={gross >= 0 ? contribution : null}/></strong></p>
    </div>
  </details>;
}

function Summary({ report, openJournal }) {
  const summary = report.summary;
  const company = report.expenses != null;
  return <>
    <section className="finance-panel">
      <div className="finance-heading">
        <div><h3>{company ? 'Profit & loss' : 'Scoped order activity'}</h3>
          <p>Amounts follow the recorded event dates in this period. Partner statements group by paid date.</p></div>
        <button type="button" onClick={() => openJournal('')}>View journal →</button>
      </div>
      <div className="finance-metrics">
        {reportKeys.filter(([key]) => company || !['expenses','profit'].includes(key)).map(([key,label,note]) =>
          <div className="finance-metric" data-main={key === 'profit' || key === 'revenue'} key={key}>
            <p>{label}</p><strong><Currency value={summary[key]}/></strong><small>{note}</small>
          </div>)}
      </div>
      {!!report.refundedHandoffs?.length && <details className="finance-note">
        <summary>Fully refunded before handoff · {report.refundedHandoffs.length}</summary>
        <p>These orders count toward completed order value and earned nothing.</p>
        {report.refundedHandoffs.map(row => <p key={row.orderId}>{date(row.at)} · {row.orderId} · <Currency value={row.amount}/></p>)}
      </details>}
      {report.incomplete && <p className="finance-note">{company
        ? 'The operating result is unavailable until the incomplete allocations are reviewed.'
        : 'Some recorded allocations need review.'} See reconciliation for the source records.</p>}
    </section>
    {report.setup && <section className="finance-panel">
      <div><h3>Setup services</h3>
        <p>Confirmed payments remain deferred until delivery. Net revenue excludes tax and deducts refunds after delivery.</p></div>
      <div className="finance-metrics">
        {[['captured','Setup payments captured'],['refunds','Setup refunds confirmed'],
          ['revenue','Net setup revenue'],['tax','Net setup tax']].map(([key,title]) =>
          <div className="finance-metric" data-main={key === 'revenue'} key={key}>
            <p>{title}</p><strong><Currency value={report.setup[key]}/></strong>
          </div>)}
      </div>
    </section>}
    <section className="finance-panel">
      <div className="finance-heading">
        <div><h3>Account balances</h3><p>Opening, movement during the period and closing. Debits are positive and credits are negative.</p></div>
      </div>
      {report.balances.length ? <FinanceTable label="Account balances table" variant="balances">
          <thead><tr><th scope="col">Account</th><th scope="col">Opening</th><th scope="col">Movement</th><th scope="col">Closing</th><th scope="col">Journal</th></tr></thead>
          <tbody>{report.balances.map(row => <tr key={row.account}>
            <th scope="row">{accountName(row.account)}</th><td><Currency value={row.opening}/></td>
            <td><Currency value={row.movement}/></td><td><Currency value={row.closing}/></td>
            <td><button type="button" aria-label={'Journal for ' + accountName(row.account)}
              onClick={() => openJournal(row.account)}>View</button></td>
          </tr>)}</tbody>
      </FinanceTable> : <p>No account movements or balances recorded in this scope.</p>}
    </section>
    {company && <Forecast/>}
  </>;
}

function Journal({ report, account, setAccount, openOrder, orderAccess }) {
  const [query, search] = useState('');
  const [kind, filter] = useState('');
  const kinds = [...new Set(report.entries.map(row => row.kind))];
  const needle = query.trim().toLowerCase();
  const rows = report.entries.filter(row => (!kind || row.kind === kind) &&
    (!account || row.lines.some(line => line.account === account)) &&
    [row.id, row.orderId, row.reference, row.source].some(value => String(value ?? '').toLowerCase().includes(needle)));
  return <section className="finance-panel">
    <h3>Journal entries</h3>
    <p>Expand an entry to review debit and credit lines. A correction has its own entry and source reference.</p>
    <div className="finance-filters">
      <label>Search journal<input type="search" value={query} placeholder="Entry, order, source or reference"
        onChange={event => search(event.target.value)}/></label>
      <label>Entry type<select value={kind} onChange={event => filter(event.target.value)}>
        <option value="">All entry types</option>
        {kind && !kinds.includes(kind) && <option value={kind}>{text(kind)}</option>}
        {kinds.map(value => <option value={value} key={value}>{text(value)}</option>)}
      </select></label>
      <label>Account<select value={account} onChange={event => setAccount(event.target.value)}>
        <option value="">All accounts</option>
        {account && !report.balances.some(row => row.account === account) && <option value={account}>{accountName(account)}</option>}
        {report.balances.map(row => <option value={row.account} key={row.account}>{accountName(row.account)}</option>)}
      </select></label>
    </div>
    <div className="finance-records">
      {rows.map(row => <details className="finance-record" key={row.id}>
        <summary><span><strong>{text(row.kind)}</strong><small>{row.orderId || row.reference || row.id}</small></span><span>{date(row.at)}</span></summary>
        <p>Posted {date(row.postedAt)} · Source {row.source || 'unavailable'}</p>
        {row.reference && <p>Reference · {row.reference}</p>}
        {row.related && <p>Related entry · {row.related}</p>}
        {row.orderId && row.kitchenId && orderAccess(row.kitchenId) &&
          <button type="button" className="text-button" onClick={() => openOrder(row.orderId)}>Open order {row.orderId} →</button>}
        <FinanceTable label="Journal debit and credit lines" variant="ledger-lines">
            <thead><tr><th scope="col">Account</th><th scope="col">Debit</th><th scope="col">Credit</th></tr></thead>
            <tbody>{row.lines.map((line,index) => <tr key={line.account + index}>
              <th scope="row">{accountName(line.account)}</th><td><Currency value={line.debit}/></td><td><Currency value={line.credit}/></td>
            </tr>)}</tbody>
        </FinanceTable>
      </details>)}
      {!rows.length && <p className="desk-empty">No entries match this period and filter.</p>}
    </div>
  </section>;
}

function ExpenseForm({ report, busy, save, onClose }) {
  return <FinanceAction {...{ busy,save,onClose }} prompt="Preview expense" confirmLabel="Submit expense"
    prepare={form => {
      const amount = toPaise(form.amount);
      return amount > 0 && amount <= 1_000_000_000_000 ? { ...form, amount, action:'SUBMIT' } : null;
    }}
    form={<>
      <label>Category<select name="category" defaultValue="" required>
        <option value="">Choose category</option>
        {report.categories.map(category => <option key={category} value={category}>{category}</option>)}
      </select></label>
      <label>Cost centre<input name="costCentre" minLength={2} maxLength={64} required/></label>
      <label>Business purpose<textarea name="purpose" rows={3} minLength={5} maxLength={240} required/></label>
      <label>Receipt reference<input name="receipt" pattern={referencePattern} maxLength={80}
        placeholder="Invoice or receipt reference" required/></label>
      <label>Amount (₹)<input name="amount" inputMode="decimal" maxLength={16} placeholder="1250.00" required/></label>
      <label>Incurred on<input type="date" name="incurred" max={report.today} required/></label>
    </>}
    details={row => <><p>{text(row.category)} · {row.costCentre} · <Currency value={row.amount}/></p>
      <p>{row.purpose}</p><p>{financeDay(row.incurred)} · {row.receipt}</p>
      <p>An independent approval is required before recognition.</p></>}>
    <h3>New expense</h3>
    <p>Use a receipt reference. Do not enter bank details or credentials.</p>
  </FinanceAction>;
}

function Expenses({ report, busy, save, onMatch }) {
  const [selected, select] = useState('');
  const [action, choose] = useState('');
  const [status, filter] = useState('');
  const [newForm, create] = useState(false);
  const rows = report.expenses.filter(row => !status || row.status === status);
  function close() { choose(''); create(false); }
  return <section className="finance-panel">
    <div className="finance-heading">
      <div><h3>Expenses</h3><p>Current workflow across all dates. The summary uses approval and reversal dates.</p></div>
      {report.can.submit && <button type="button" className="primary" disabled={busy || newForm}
        onClick={() => { create(true); choose(''); }}>New expense</button>}
    </div>
    {newForm && <ExpenseForm report={report} {...{ busy,save }} onClose={close}/>}
    <label className="finance-inline">Expense status<select value={status} disabled={busy} onChange={event => { filter(event.target.value); choose(''); }}>
      <option value="">All statuses</option>
      {Array.from(new Set(report.expenses.map(row => row.status))).map(value => <option key={value} value={value}>{text(value)}</option>)}
    </select></label>
    <div className="finance-records">
      {rows.map(row => <details open={selected === row.id ? true : undefined} className="finance-record" key={row.id}>
        <summary><span><strong>{text(row.category)} · {row.costCentre}</strong><small>{row.purpose}</small></span>
          <span><Currency value={row.amount}/> <Tag tone={row.status === 'RECONCILED' ? 'green' : 'neutral'}>{text(row.status)}</Tag></span></summary>
        <p>Incurred {financeDay(row.incurred)} · {row.receipt} · {row.creator}</p>
        <p>Expense · {row.id}</p>
        <ol className="desk-events">{row.events.map((event,index) => <li key={index}>
          <strong>{text(event.status)}</strong> · {event.actor} · {date(event.at)}
          {event.reference && <p>Reference · {event.reference}</p>}{event.reason && <p>{event.reason}</p>}
        </li>)}</ol>
        <div className="desk-actions">
          {row.actions.filter(key => expenseActions[key]).map(key => <button type="button" key={key} disabled={busy}
            onClick={() => { select(row.id); choose(key); create(false); }}>{expenseActions[key][0]}</button>)}
          {row.status === 'PAID' && report.can.reconcile && <button type="button" onClick={() => {
            const payment = row.events.findLast(event => event.status === 'PAID');
            onMatch(payment?.reference ?? '');
          }}>Match in reconciliation →</button>}
        </div>
        {!!action && row.id === selected && row.actions.includes(action) && <FinanceAction key={row.id + action} {...{ busy,save }} onClose={close}
          prompt="Preview change" confirmLabel={expenseActions[action][0]}
          prepare={form => ({ ...form, action, id:row.id })}
          form={['REJECT','REVERSE'].includes(action) ? <label>Reason<textarea name="reason" minLength={5} maxLength={240} required/></label> :
            action === 'PAY' ? <label>Payment reference<input name="reference" pattern={referencePattern} maxLength={80} required/></label> : null}
          details={form => <><p>Expense {row.id} · <Currency value={row.amount}/></p><p>{expenseActions[action][1]}</p>
            {form.reason && <p>{form.reason}</p>}{form.reference && <p>{form.reference}</p>}</>}>
          <h4>{expenseActions[action][0]}</h4><p>{expenseActions[action][1]}</p>
        </FinanceAction>}
      </details>)}
      {!rows.length && <p>No expenses match this view.</p>}
    </div>
  </section>;
}

function Reconciliation({ report, busy, save, highlighted }) {
  const [editing, choose] = useState('');
  const anchor = useRef(null);
  useEffect(() => {
    if (highlighted && anchor.current) {
      anchor.current.focus({preventScroll:true});
      anchor.current.scrollIntoView({block:'center'});
    }
  }, [highlighted]);
  return <>
    <section className="finance-panel">
      <div className="finance-heading">
        <div><h3>Unmatched movements</h3><p>Current queue across all dates. Enter the amount and direction from the bank record to match it.</p></div>
        <Tag tone={report.unmatched.length ? 'amber' : 'green'}>{report.unmatched.length} unmatched</Tag>
      </div>
      <div className="finance-records">
        {report.unmatched.map(row => <div className="finance-record finance-match" data-highlight={row.reference === highlighted} key={row.id} tabIndex={-1} ref={row.reference === highlighted ? anchor : undefined}>
          <div className="finance-heading"><div><strong>{text(row.kind)}</strong><p>{row.reference} · {date(row.at)}</p></div>
            <strong><Currency value={row.amount}/></strong></div>
          {report.can.reconcile && editing !== row.id &&
            <button type="button" disabled={busy} onClick={() => choose(row.id)}>Match movement</button>}
          {editing === row.id && report.can.reconcile && <FinanceAction {...{ busy,save }} onClose={() => choose('')}
            prompt="Preview match" confirmLabel="Record reconciliation"
            prepare={form => {
              const bankAmount = toPaise(form.bankAmount);
              if (!bankAmount || !['IN','OUT'].includes(form.direction)) return null;
              return { action:'RECONCILE', id:row.id, reference:row.reference, bankReference:form.bankReference,
                amount:form.direction === 'OUT' ? -bankAmount : bankAmount };
            }}
            form={<>
              <p>Transaction reference · {row.reference}</p>
              <label>Bank reference<input name="bankReference" pattern={referencePattern} maxLength={80} required/></label>
              <label>Bank amount (₹)<input name="bankAmount" inputMode="decimal" maxLength={16} placeholder="1250.00" required/></label>
              <label>Direction in bank statement<select name="direction" defaultValue="" required>
                <option value="">Choose direction</option><option value="IN">Money in (credit)</option><option value="OUT">Money out (debit)</option>
              </select></label>
            </>}
            details={form => <><p>Transaction reference · {row.reference}</p><p>Bank reference · {form.bankReference}</p>
              <p>Expected signed amount · <Currency value={row.amount}/></p>
              <p>Entered bank movement · <Currency value={form.amount}/></p>
              {form.amount !== row.amount && <p className="finance-note">The entered movement differs from the source amount.</p>}
              <p>Records a local match. No external payment is made.</p></>}/>}
        </div>)}
        {!report.unmatched.length && <p>No unmatched movements in this scope.</p>}
      </div>
    </section>
    <section className="finance-panel">
      <h3>Matched in this period</h3>
      <p>Local reconciliation history for the selected reporting dates.</p>
      {report.matches?.length ? <FinanceTable label="Matched movements table" variant="matches">
          <thead><tr><th scope="col">Movement</th><th scope="col">Transaction reference</th><th scope="col">Bank reference</th><th scope="col">Signed amount</th></tr></thead>
          <tbody>{report.matches.map(row => <tr key={row.id}><th scope="row">{text(row.kind)}<br/><small>{date(row.at)}</small></th>
            <td>{row.reference}</td><td>{row.bankReference}</td><td><Currency value={row.amount}/></td></tr>)}</tbody>
      </FinanceTable> : <p>No matched movements recorded for this period.</p>}
    </section>
    <section className="finance-panel">
      <h3>Unallocated records & exceptions</h3>
      <p>Current review queue across all dates. Missing allocation is never treated as ₹0.</p>
      {report.issues.length ? <ul className="finance-issues">
        {report.issues.map((row,index) => <li key={row.source + index}><strong>{row.source}</strong><p>{row.reason}</p></li>)}
      </ul> : <p>No allocation exceptions recorded in this scope.</p>}
    </section>
  </>;
}

export function Finance({ target, data, busy, request, clear, openOrder, orderAccess }) {
  const [report, show] = useState(data);
  const [filters, setFilters] = useState({ period:data.period, date:data.today, kitchenId:'' });
  const [view, setView] = useState(target?.section === 'reconciliation' ? 'reconciliation' : 'summary');
  const [account, setAccount] = useState('');
  const [highlighted, highlight] = useState(target?.reference || '');
  const [task, setTask] = useState('');
  const [error, fail] = useState('');
  const [notice, note] = useState('');
  const job = useRef(null);
  const content = useRef(null);
  useEffect(() => () => job.current?.abort(), []);

  function openView(next) {
    setView(next);
    requestAnimationFrame(() => { content.current?.focus({ preventScroll:true }); content.current?.scrollIntoView({ block:'nearest' }); });
  }
  async function load(next = filters, format = null) {
    if (job.current) return;
    setTask(format || 'REPORT');
    fail('');
    note('');
    const controller = new AbortController();
    job.current = controller;
    const result = await request(null, { type:'finance', action:format ? 'EXPORT' : 'REPORT',
      period:next.period, date:next.date, ...(next.kitchenId && { kitchenId:next.kitchenId }) }, controller.signal);
    if (controller.signal.aborted) return;
    job.current = null;
    setTask('');
    if (result.status === 401) return clear(result.error);
    if (result.status === 403) show(null);
    if (!result.data?.summary) return fail(result.error || 'Could not load this report.');
    setFilters(next);
    show(result.data);
    if (format) {
      try { await downloadFinance(result.data, format); }
      catch { fail('Could not export this report. Please try again.'); }
    }
  }
  async function save(fields) {
    if (job.current) return { error:'Wait for the current action to finish.' };
    setTask(fields.action);
    fail('');
    note('');
    const controller = new AbortController();
    job.current = controller;
    const result = await request(null, {type:'finance',...fields}, controller.signal);
    if (controller.signal.aborted) return { error:'The request was interrupted.' };
    job.current = null;
    setTask('');
    if (result.status === 401) { clear(result.error); return {error:result.error}; }
    if (result.status === 403) { show(null); fail(result.error); return {error:result.error}; }
    if (result.error || !result.data?.id) return { error:result.error
      ? result.error + (result.status == null || result.status >= 500 ? ' Check the expense or bank movement before repeating the action.' : '')
      : 'The change was not confirmed. Check the current record.' };
    await load(filters);
    note('Recorded.');
    return { id:result.data.id };
  }
  const disabled = busy || !!task;
  const views = { summary:'Summary', journal:'Journal', ...(report?.expenses != null && {expenses:'Expenses'}),
    reconciliation:'Reconciliation' };
  const current = Object.hasOwn(views,view) ? view : 'summary';
  return <div className="desk finance" aria-busy={!!task}>
    {report && <FinanceToolbar {...{ report,filters,load }} busy={disabled} onExport={format => load(filters,format)}
      canExport={report.can.export && !error}/>}
    {error && <p role="alert">{error}{report && ' Showing the last loaded report.'}</p>}
    {!report && <div><button type="button" disabled={disabled} onClick={() => load()}>Retry report</button></div>}
    {notice && <p role="status" className="review-success">{notice}</p>}
    {report && <>
      <nav className="finance-nav" aria-label="Finance views">
        {Object.entries(views).map(([key,label]) => <button type="button" key={key} disabled={disabled}
          aria-current={current === key ? 'page' : undefined} onClick={() => openView(key)}>{label}</button>)}
      </nav>
      <div className="finance-content" ref={content} tabIndex={-1} aria-label={views[current]}>
        {current === 'summary' && <Summary report={report} openJournal={value => { setAccount(value); openView('journal'); }}/>}
        {current === 'journal' && <Journal {...{ report,account,setAccount,openOrder,orderAccess }}/>}
        {current === 'expenses' && <Expenses {...{ report,save }} busy={disabled || !!error} onMatch={ref => { highlight(ref); openView('reconciliation'); }}/>}
        {current === 'reconciliation' && <Reconciliation {...{ report,save,highlighted }} busy={disabled || !!error}/>}
      </div>
    </>}
  </div>;
}
