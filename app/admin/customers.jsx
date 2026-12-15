import { useState } from 'react';
import { normalizePhone } from '../../lib/operations.mjs';
import { kinds } from '../../lib/service-desk.mjs';
import { Confirm, usePreviewButton, Split, Tabs, Tag, date, money, text } from './desk';

const impact = {
  WARNING: 'Record a warning. The customer can still place orders.',
  PROMO: 'Record a promotion restriction. This does not block new orders.',
  TIMED: 'Block new orders for the chosen duration.',
  SUSPEND: 'Block new orders until this restriction is lifted.',
  BAN: 'Send a permanent ban proposal to an independent reviewer. The proposal alone does not block new orders.',
  APPROVE_BAN: 'Approve a permanent ban on new orders.',
  DECLINE_BAN: 'Decline this proposal. Other restrictions stay in place.',
  LIFT: 'Lift this notice only. Other restrictions stay in place.',
  UPHOLD: 'Keep the original notice in effect and record the appeal outcome.',
  OVERTURN: 'Lift the appealed notice and record the outcome. Other restrictions stay in place.',
};
const actions = { ISSUE:'Issue notice', APPROVE_BAN:'Approve ban', DECLINE_BAN:'Decline ban', LIFT:'Lift notice',
  UPHOLD:'Uphold notice', OVERTURN:'Overturn notice' };

function Enforcement({ customer, selection, cancel, busy, save }) {
  const { action, notice } = selection;
  const [kind, setKind] = useState('WARNING');
  const [preview, setPreview] = useState(null);
  const previewButton = usePreviewButton(preview);
  const issue = action === 'ISSUE';
  const noticeKind = issue ? kind : notice.kind;
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.minutes) values.minutes = Number(values.minutes);
    else delete values.minutes;
    setPreview(values);
  }
  async function confirm() {
    if (await save({ type:'customers', customerId:customer.id, version:customer.version, action,
      noticeId:notice?.id, ...preview })) cancel();
  }
  return <section className="desk-editor">
    <h3>{actions[action]} · {customer.maskedPhone}</h3>
    {notice && <p>{kinds[notice.kind]} · {notice.message}</p>}
    <form hidden={!!preview} onSubmit={submit}>
      {issue && <label>Notice type
        <select name="kind" value={kind} onChange={event => setKind(event.target.value)}>
          {Object.entries(kinds).map(([value,label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>}
      {issue && ['PROMO','TIMED'].includes(kind) && <label>Duration in minutes {kind === 'PROMO' && '(optional)'}
        <input type="number" name="minutes" min={1} max={43200} required={kind === 'TIMED'} placeholder="1 to 43,200"/>
      </label>}
      <p>{impact[issue ? kind : action]} Paid orders and support stay available.</p>
      <label>Customer notice<textarea name="message" rows={3} minLength={10} maxLength={500} required placeholder="Explain what changes and how to get help."/></label>
      <label>Internal reason<textarea name="reason" rows={2} minLength={10} maxLength={300} required/></label>
      <label>Internal evidence<textarea name="evidence" rows={3} minLength={10} maxLength={1000} required placeholder="Use record references. Omit codes, bank details and credentials."/></label>
      <div className="desk-actions"><button ref={previewButton} className="primary" disabled={busy}>Preview decision</button>
        <button type="button" disabled={busy} onClick={cancel}>Cancel</button></div>
    </form>
    {preview && <Confirm busy={busy} summary={kinds[noticeKind] + ' · ' + actions[action]}
      onCancel={() => setPreview(null)} onSave={confirm} danger={issue || action === 'APPROVE_BAN'} label="Confirm decision">
      <p>{impact[issue ? kind : action]}</p>
      {preview.minutes && <p>{preview.minutes} minutes</p>}
      <b>{action === 'DECLINE_BAN' || (issue && kind === 'BAN') ? 'Proposed notice · private during review' : 'Visible to customer'}</b><p>{preview.message}</p>
      <b>Internal only</b><p>{preview.reason}</p><p>{preview.evidence}</p>
    </Confirm>}
  </section>;
}

function Customer({ row, openSupport, openOrder, orderAccess, canEnforce, support, busy, save }) {
  const [selection, choose] = useState(null);
  const button = (action, notice) => <button disabled={busy || !!selection} onClick={() => choose({ action, notice })}>{actions[action]}</button>;
  return <>
    <div className="desk-line"><h2>{row.maskedPhone}</h2><Access row={row}/></div>
    <p className="desk-id">{row.id}</p>
    <p>{row.verifiedAt ? 'Mobile verified · ' + date(row.verifiedAt) : 'Verification date unavailable'}</p>
    {row.promotionBlocked && <Tag tone="amber">Promotions restricted</Tag>}
    <div className="desk-totals">
      {row.orderCount != null && <span>Orders<strong>{row.orderCount}</strong></span>}
      {row.paidPaise != null && <span>Paid<strong>{money(row.paidPaise)}</strong></span>}
      {row.refundedPaise != null && <span>Refunded<strong>{money(row.refundedPaise)}</strong></span>}
    </div>
    <div className="desk-line"><h3>Notices & appeals</h3>{canEnforce && button('ISSUE')}</div>
    {selection?.action === 'ISSUE' && <Enforcement customer={row} {...{ selection, busy, save }} cancel={() => choose(null)}/>}
    {!row.notices.length && <p>No notices recorded.</p>}
    {row.notices.map(notice => <section key={notice.id} className="desk-ticket">
      <div className="desk-line"><strong>{kinds[notice.kind]}</strong>
        <Tag tone={notice.status === 'PENDING' ? 'amber' : 'neutral'}>{text(notice.status)}</Tag></div>
      <small>{date(notice.createdAt)}{notice.endsAt && ' · Ends ' + date(notice.endsAt)}</small>
      <p>{notice.message}</p>
      {(notice.reason || notice.evidence) && <details><summary>Internal review details</summary>
        <p>{notice.reason}</p><p>{notice.evidence}</p></details>}
      {notice.appeal && <div className="desk-note"><strong>Appeal · {text(notice.appeal.status)}</strong>
        <p>{notice.appeal.reason}</p><p>{notice.appeal.message}</p></div>}
      {notice.status === 'PENDING' && !notice.canDecide && <p>Awaiting an independent ban reviewer.</p>}
      {notice.appeal?.status === 'PENDING' && !notice.canResolve && <p>Awaiting an independent appeal reviewer.</p>}
      <div className="desk-actions">
        {notice.canDecide && <>{button('APPROVE_BAN', notice)}{button('DECLINE_BAN', notice)}</>}
        {notice.canResolve && <>{button('UPHOLD', notice)}{button('OVERTURN', notice)}</>}
        {canEnforce && notice.status === 'ACTIVE' && notice.appeal?.status !== 'PENDING' && button('LIFT', notice)}
      </div>
      {selection?.notice?.id === notice.id && <Enforcement customer={row} {...{ selection, busy, save }} cancel={() => choose(null)}/>}
    </section>)}
    {row.orderCount != null && <details className="desk-history"><summary>Order history · {row.orderCount}</summary>
      {row.orders.map(order => <div key={order.id}>
        <strong>{text(order.status)} · {date(order.createdAt)}</strong>{orderAccess(order.kitchenId) ? <button className="text-button" disabled={busy} onClick={() => openOrder(order.id)}>Open order {order.id} →</button> : <p>Order · {order.id}</p>}<p>Kitchen · {order.kitchenId}</p>
        {order.paidPaise != null && <p>Paid {money(order.paidPaise)} · Refunded {money(order.refundedPaise)}</p>}
        {order.refundStatus && <p>Refund · {text(order.refundStatus)}</p>}
      </div>)}</details>}
    {support && row.cases && <details className="desk-history"><summary>Support history · {row.cases.length}</summary>
      {row.cases.map(item => <div key={item.id}><strong>{text(item.topic)} · {text(item.status)}</strong><p>{date(item.createdAt)}</p>
        <button className="text-button" disabled={busy} onClick={() => openSupport(item.id)}>Open case {item.id} →</button></div>)}</details>}
    {!!row.history?.length && <details className="desk-history"><summary>Account activity</summary>
      {row.history.map((item, index) => <div key={index}><strong>{text(item.action)}</strong><p>{date(item.at)}</p><p>{item.reason}</p></div>)}</details>}
  </>;
}

function Access({ row }) {
  return <Tag tone={row.blocked ? 'red' : 'green'}>{row.blocked ? 'Orders restricted' : 'No order restriction'}</Tag>;
}

export function Customers({ data, permissions, searchPhone, busy, ...props }) {
  const [tab, select] = useState('all');
  const [query, setQuery] = useState('');
  const [matching, setMatching] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function search(event) {
    event.preventDefault();
    const phone = normalizePhone(query);
    if (!phone) return setError('Enter an exact 10-digit Indian mobile number.');
    setLoading(true);
    const result = await searchPhone(phone, 'customers');
    setLoading(false);
    if (result?.error) return setError(result.error);
    setMatching(new Set(result.data.customers.map(row => row.id)));
  }
  const visible = data.customers.filter(row => !matching || matching.has(row.id));
  const groups = {
    all: { label:'All customers', rows:visible },
    restricted: { label:'Restricted', rows:visible.filter(row => row.blocked || row.promotionBlocked) },
    bans: { label:'Ban reviews', rows:visible.filter(row => row.notices.some(item => item.status === 'PENDING')) },
    appeals: { label:'Appeals', rows:visible.filter(row => row.notices.some(item => item.appeal?.status === 'PENDING')) },
  };
  return <div className="desk">
    <form className="desk-tools" onSubmit={search} autoComplete="off">
      <input type="search" aria-label="Exact mobile number" placeholder="Search by exact mobile number" inputMode="tel"
        required value={query} disabled={busy || loading} onChange={event => { setError(''); setMatching(null); setQuery(event.target.value); }}/>
      <button className="primary" disabled={busy || loading}>{loading ? 'Searching…' : 'Search'}</button>
      <button type="button" disabled={busy || loading} onClick={() => { setMatching(null); setQuery(''); setError(''); }}>Reset</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <Tabs label="Customer filters" choices={groups} current={tab} onChange={select} disabled={busy}/>
    <Split key={tab} label={groups[tab].label} rows={groups[tab].rows} busy={busy} renderItem={row => <>
      <span className="desk-line"><strong>{row.maskedPhone}</strong><Access row={row}/></span>
      <small>{row.id}</small>
      {row.promotionBlocked && <Tag tone="amber">Promotions restricted</Tag>}
      {row.notices.some(item => item.canResolve || item.canDecide) && <span>Decision needed</span>}
    </>}>{row => <Customer row={row} canEnforce={permissions.includes('customers.enforce')}
      support={data.permissions.includes('support.read')} busy={busy} {...props}/>}</Split>
  </div>;
}

function Closure({ row, busy, save }) {
  const [reason, setReason] = useState('');
  const [preview, show] = useState(false);
  const previewButton = usePreviewButton(preview);
  return <>
    <div className="desk-line"><h2>{text(row.action)} account</h2><Tag>{text(row.status)}</Tag></div>
    <p>{text(row.app)} · {row.maskedPhone}</p><p className="desk-id">{row.id}</p>
    <p>Requested {date(row.requestedAt)}</p>
    <div className="desk-note">This review records readiness only. It does not erase data or change sign-in access.</div>
    {[['Holds',row.holds], ['Records to retain',row.retained], ['Eligible for removal',row.removable]].map(([label, items]) =>
      <section key={label} className="desk-ticket"><strong>{label}</strong>
        {items.length ? <ul>{items.map(value => <li key={value}>{text(value)}</li>)}</ul> : <p>None listed.</p>}
      </section>)}
    {row.status !== 'READY' && (row.holds.length ? <p>Resolve all holds before marking this request ready.</p>
      : <section className="desk-editor">
        {preview ? <Confirm summary="Mark ready for manual processing?" busy={busy} onCancel={() => show(false)}
          onSave={() => save({ type:'customers', action:'REVIEW_CLOSURE', id:row.id, version:row.version, reason })}>
          <p>{reason}</p><p>All retained records stay intact.</p></Confirm> :
          <form onSubmit={event => { event.preventDefault(); show(true); }}>
            <label>Identity check and retention review
              <textarea rows={3} value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={300} required/>
            </label>
            <label className="desk-check"><input type="checkbox" required/>I verified the request and reviewed the retention requirements.</label>
            <button ref={previewButton} disabled={busy}>Preview review</button>
          </form>}
      </section>)}
  </>;
}

export function Closures({ data, busy, save }) {
  const [tab, select] = useState('All');
  const choices = Object.fromEntries(['All','REQUESTED','HELD','READY'].map(status => [status,
    { label:text(status), rows:data.closures.filter(row => status === 'All' || row.status === status) }]));
  return <div className="desk">
    <Tabs label="Request filters" choices={choices} current={tab} onChange={select} disabled={busy}/>
    <Split key={tab} label="Account requests" rows={choices[tab].rows} busy={busy} renderItem={row => <>
      <span className="desk-line"><strong>{row.maskedPhone}</strong><Tag>{text(row.status)}</Tag></span>
      <span>{text(row.app)} · {text(row.action)}</span><small>{date(row.requestedAt)}</small>
    </>}>{row => <Closure {...{ row, busy, save }}/>}</Split>
  </div>;
}
