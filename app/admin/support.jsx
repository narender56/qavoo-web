import { useState, useEffect } from 'react';
import { caseStates, priorities, nextStates, deadline } from '../../lib/service-desk.mjs';
import { Confirm, usePreviewButton, Split, Tabs, Tag, date, money, text } from './desk';
import { dispatchDecisions, dispatchIssues, dispatchStates, pendingDispatch } from '../../lib/admin-dispatch.mjs';

const resolved = row => ['RESOLVED','CLOSED'].includes(row.status);
const late = (row, now) => !resolved(row) && !row.firstRespondedAt && Date.parse(row.firstResponseDueAt) < now;
const labels = { REPLY:'Reply', NOTE:'Internal note', ASSIGN:'Assign', UPDATE:'Change status or priority' };
const options = choices => Object.entries(choices).map(([key,label]) => <option key={key} value={key}>{label}</option>);

function Targets({ sla, busy, save }) {
  const [preview, show] = useState(null);
  const previewButton = usePreviewButton(preview);
  return <details className="desk-ticket">
    <summary>First response targets</summary>
    <p>Set minutes for each priority. New cases use these targets. Changing an unanswered case’s priority recalculates its deadline from the time it opened.</p>
    <form hidden={!!preview} onSubmit={event => {
      event.preventDefault();
      show(Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key,val]) => [key, Number(val)])));
    }}>
      <div className="desk-fields">
        {Object.entries(priorities).map(([key,label]) => <label key={key}>{label} (minutes)
          <input required name={key} defaultValue={sla.minutes[key]} type="number" min={1} max={10080}/>
        </label>)}
      </div>
      <button ref={previewButton} disabled={busy}>Preview targets</button>
    </form>
    {preview && <Confirm summary="Update first response targets?" busy={busy} onCancel={() => show(null)}
      onSave={() => save({ type:'support', action:'SET_SLA', version:sla.version, minutes:preview })}>
      {Object.keys(priorities).map(key => <p key={key}>{priorities[key]} · {sla.minutes[key]} → {preview[key]} min</p>)}
    </Confirm>}
  </details>;
}

function CaseActions({ row, busy, save }) {
  const [mode, choose] = useState('');
  const [preview, show] = useState(null);
  const previewButton = usePreviewButton(preview);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [ownerId, setOwner] = useState(row.ownerId || '');
  const [message, setMessage] = useState('');
  const publicMessage = mode === 'REPLY' || (mode === 'UPDATE' && status && row.verified);
  const needsText = ['NOTE','REPLY'].includes(mode) || (mode === 'UPDATE' && (status === 'RESOLVED' || (resolved(row) && status === 'OPEN')));
  const allowed = [row.verified && row.canReply && 'REPLY', row.canNote && 'NOTE', row.canManage && 'ASSIGN', row.canManage && 'UPDATE'].filter(Boolean);
  function present(event) {
    event.preventDefault();
    const changes = mode === 'ASSIGN' ? { ownerId: ownerId || null } :
      { ...(status && { status }), ...(priority && { priority }), ...(message.trim() && { message:message.trim() }) };
    show({ type:'support', id:row.id, version:row.version, action:mode, ...changes });
  }
  if (!mode) return <div className="desk-actions">{allowed.map(action =>
    <button className={action === 'REPLY' ? 'primary' : undefined} disabled={busy} key={action} onClick={() => choose(action)}>{labels[action]}</button>)}
  </div>;
  if (preview) return <Confirm busy={busy} summary={labels[mode]} onCancel={() => show(null)} onSave={() => save(preview)}>
    {mode === 'ASSIGN' && <p>{row.ownerName || 'Unassigned'} → {row.assignees.find(person => person.id === ownerId)?.name || 'Unassigned'}</p>}
    {status && <p>{caseStates[row.status]} → {caseStates[status]}</p>}
    {priority && <p>{priorities[row.priority]} → {priorities[priority]}</p>}
    {preview.message && <><b>{publicMessage ? 'Visible in the app' : 'Staff only'}</b><p>{preview.message}</p></>}
  </Confirm>;
  return <form className="desk-editor" onSubmit={present}>
    <h3>{labels[mode]}</h3>
    {mode === 'ASSIGN' && <label>Case owner<select value={ownerId} onChange={event => setOwner(event.target.value)}>
      <option value="">Unassigned</option>
      {row.assignees.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
    </select></label>}
    {mode === 'UPDATE' && <div className="desk-fields">
      <label>Status<select value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">Keep {caseStates[row.status]}</option>
        {nextStates(row.status).filter(key => !pendingDispatch(row.dispatch?.state) || !['RESOLVED','CLOSED'].includes(key))
          .map(key => <option value={key} key={key}>{key === 'OPEN' && resolved(row) ? 'Reopen' : caseStates[key]}</option>)}
      </select></label>
      <label>Priority<select value={priority} onChange={event => setPriority(event.target.value)}>
        <option value="">Keep {priorities[row.priority]}</option>
        {Object.keys(priorities).filter(key => key !== row.priority).map(key => <option key={key} value={key}>{priorities[key]}</option>)}
      </select></label>
    </div>}
    {mode !== 'ASSIGN' && <>
      <label>{publicMessage ? 'Message visible in the app' : 'Staff only'}{!needsText && ' (optional)'}
        <textarea required={needsText} maxLength={1600} rows={4} value={message} onChange={event => setMessage(event.target.value)}
          placeholder={status === 'RESOLVED' ? 'Describe the outcome.' : 'Omit passwords, codes and bank details.'}/>
      </label>
      <p>Updates stay in Qavoo. This action cannot issue refunds or change payments.</p>
    </>}
    <div className="desk-actions">
      <button ref={previewButton} className="primary" disabled={busy || (needsText && !message.trim()) ||
        (mode === 'ASSIGN' && ownerId === (row.ownerId || '')) || (mode === 'UPDATE' && !status && !priority)}>Preview change</button>
      <button type="button" disabled={busy} onClick={() => {
        choose(''); setStatus(''); setPriority(''); setOwner(row.ownerId || ''); setMessage('');
      }}>Cancel</button>
    </div>
  </form>;
}

function DispatchReview({ row, busy, save }) {
  const [decision, choose] = useState('');
  const [reason, write] = useState('');
  const [preview, show] = useState(null);
  const previewButton = usePreviewButton(preview);
  const dispatch = row.dispatch;
  const decisions = dispatch.canApproveReturn ? dispatchDecisions : {RETRY:dispatchDecisions.RETRY};
  return <section className="desk-ticket">
    <div className="desk-line"><h3>Delivery exception</h3><Tag tone="amber">{dispatchStates[dispatch.state]}</Tag></div>
    {dispatch.issue && <p>{dispatchIssues[dispatch.issue]}</p>}
    {dispatch.updatedAt && <p>Updated {date(dispatch.updatedAt)}</p>}
    {dispatch.state==='REVIEW' && !dispatch.canApproveReturn && <p>Still at the kitchen. Retry or reassign before dispatch.</p>}
    {dispatch.canReview && <>
      <form className="desk-editor" hidden={!!preview} onSubmit={event => {
        event.preventDefault();
        show({type:'support',action:'REVIEW_DISPATCH',id:row.id,version:row.version,
          dispatchVersion:dispatch.version,decision,reason:reason.trim()});
      }}>
        <label>Support decision<select required value={decision} onChange={event => choose(event.target.value)}>
          <option value="">Choose a decision</option>{options(decisions)}
        </select></label>
        <label>Review reason · Staff only<textarea rows={3} minLength={10} maxLength={300} required
          value={reason} onChange={event => write(event.target.value)}/></label>
        <button ref={previewButton} className="primary" disabled={busy || !decision || reason.trim().length<10}>Preview decision</button>
      </form>
      {preview && <Confirm label="Save decision" busy={busy} onCancel={() => show(null)} onSave={() => save(preview)}
        summary={dispatchDecisions[preview.decision]} blocked={preview.version!==row.version || preview.dispatchVersion!==dispatch.version}>
        <p>{preview.reason}</p><p>The kitchen records the outcome in Partner. Payment and settlement decisions stay in their own review.</p>
      </Confirm>}
    </>}
  </section>;
}

function Case({ row, now, busy, save, openOrder, orderAccess }) {
  return <>
    <div className="desk-line"><h2>{row.title}</h2><Tag tone={resolved(row) ? 'green' : 'blue'}>{caseStates[row.status]}</Tag></div>
    <p className="desk-id">{row.id}</p>
    <p>{row.source === 'WEB' ? 'Website' : 'App'} · Opened {date(row.createdAt)}</p>
    <div className="desk-line">
      <Tag tone={row.verified ? 'green' : 'amber'}>{row.verified ? 'Verified account' : 'Unverified contact'}</Tag>
      <Tag tone={late(row, now) ? 'red' : ''}>{resolved(row) && !row.firstRespondedAt ? 'No public reply' : deadline(row, now)}</Tag>
    </div>
    <div className="desk-totals">
      <span>Owner<strong>{row.ownerName || 'Unassigned'}</strong></span>
      <span>Priority<strong>{priorities[row.priority]}</strong></span>
    </div>
    <p>{row.firstRespondedAt ? 'First response · ' + date(row.firstRespondedAt) : 'Response target · ' + date(row.firstResponseDueAt)}</p>
    {!row.verified && <div className="desk-note">Account ownership is unverified. A website request cannot authorize account changes. Replies unlock after an authenticated claim in the matching app.</div>}
    {row.contact && <details className="desk-history"><summary>Submitted contact details · Staff only</summary>
      <p>{row.contact.name} · {text(row.contact.app)}</p><p>{row.contact.email}</p><p>{row.contact.phone || 'No mobile supplied'}</p>
    </details>}
    {!!row.links.length && <details className="desk-history"><summary>Linked records · {row.links.length}</summary>
      {row.links.map(item => <div key={item.kind + item.id}>
        <strong>{text(item.kind)} · {text(item.status)}</strong>{item.kind === 'order' && orderAccess(row.kitchenId)
          ? <button className="text-button" disabled={busy} onClick={() => openOrder(item.id)}>Open order {item.id} →</button>
          : <p>{item.id}</p>}
        {item.amountPaise != null && <p>Amount · {money(item.amountPaise)}</p>}
        {item.refundPaise != null && <p>Refunded · {money(item.refundPaise)}</p>}
      </div>)}
    </details>}
    {row.dispatch && <DispatchReview key={row.id + ':' + row.dispatch.version} {...{ row,busy,save }}/>}
    <CaseActions {...{ row, busy, save }}/>
    <h3>Conversation & activity</h3>
    <ol className="desk-events">{row.events.slice().reverse().map((event,index) =>
      <li key={index} data-internal={event.public === false || event.kind === 'NOTE' || event.actor === 'WEBSITE'}>
        <div className="desk-line"><strong>{event.actorName || text(event.actor)} · {text(event.kind)}</strong>
          {(event.public === false || event.kind === 'NOTE' || event.actor === 'WEBSITE') && <Tag tone="amber">Staff only</Tag>}
          {event.public === true && <Tag tone="green">In app</Tag>}
        </div>
        <small>{date(event.at)}{event.status && ' · ' + caseStates[event.status]}</small>
        {event.message && <p>{event.message}</p>}
      </li>)}
    </ol>
  </>;
}

export function Support({ data, busy, save, employee, target, openOrder, orderAccess }) {
  const [tab, select] = useState('all');
  const [state, filter] = useState('');
  const [priority, pick] = useState('');
  const [query, search] = useState('');
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const needle = query.trim().toLowerCase();
  const rows = data.cases.filter(row => (!state || row.status === state) && (!priority || row.priority === priority)
    && [row.id, row.title, row.ownerName, ...row.links.map(item => item.id)].some(item => item?.toLowerCase().includes(needle)));
  const choices = {
    all:{ label:'All cases', rows }, mine:{ label:'Mine', rows:rows.filter(row => row.ownerId === employee.id) },
    unassigned:{ label:'Unassigned', rows:rows.filter(row => !resolved(row) && !row.ownerId) },
    overdue:{ label:'Overdue', rows:rows.filter(row => late(row,now)) },
    unverified:{ label:'Unverified', rows:rows.filter(row => !row.verified) },
  };
  return <div className="desk">
    {data.outboxUnavailable && <p role="alert">Website queue unavailable. Check the local submission store.</p>}
    {data.queuedContacts > 0 && <div className="desk-line desk-note">
      <strong>Website requests awaiting sync · {data.queuedContacts}</strong>
      <button disabled={busy} onClick={() => save({ type:'support', action:'SYNC_CONTACTS' })}>Sync up to 10 requests</button>
    </div>}
    {data.permissions.canConfigureSla && <Targets key={data.sla.version} sla={data.sla} {...{ save, busy }}/>}
    <div className="desk-tools">
      <input type="search" aria-label="Search cases" placeholder="Case ID, topic, owner or linked ID" value={query} disabled={busy} onChange={event => search(event.target.value)}/>
      <select aria-label="Filter by status" value={state} disabled={busy} onChange={event => filter(event.target.value)}>
        <option value="">All statuses</option>{options(caseStates)}
      </select>
      <select aria-label="Filter by priority" value={priority} disabled={busy} onChange={event => pick(event.target.value)}>
        <option value="">All priorities</option>{options(priorities)}
      </select>
    </div>
    <Tabs label="Case filters" choices={choices} current={tab} onChange={select} disabled={busy}/>
    <Split key={tab} target={tab === 'all' && !needle && !state && !priority ? target?.id : null}
      label={choices[tab].label} rows={choices[tab].rows} busy={busy} renderItem={row => <>
        <span className="desk-line"><strong>{row.title}</strong><Tag tone={row.priority === 'CRITICAL' ? 'red' : 'blue'}>{priorities[row.priority]}</Tag></span>
        <span>{caseStates[row.status]} · {row.ownerName || 'Unassigned'}</span>
        <small>{row.id}</small>
        <span className="desk-line"><small>{row.verified ? 'Verified' : 'Unverified'}</small>
          {!resolved(row) && <Tag tone={late(row, now) ? 'red' : ''}>{deadline(row, now)}</Tag>}</span>
      </>}>
      {row => <Case {...{ row, busy, save, now, openOrder, orderAccess }}/>}
    </Split>
  </div>;
}
