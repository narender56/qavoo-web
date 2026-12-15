'use client';

import { useEffect, useRef, useState } from 'react';
import {
  attentionRows, byDeadline, compareMetrics, dateInput, exactRecords, inScope, normalizePhone,
  overdue, queueRecords, queues, recordsInWindow, stages, timeline, windowFor,
} from '../../lib/operations.mjs';
import './operations.css';

const periods = { all: 'All dates', today: 'Today', yesterday: 'Yesterday', week: 'Last 7 days', month: 'Last 30 days', custom: 'Custom dates' };
const kinds = { support: 'Support case', kitchen: 'Kitchen', order: 'Order', payout: 'Payout', report: 'Kitchen report', dispute: 'Dispute', application: 'Application', location: 'Location change' };
const dateFormat = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const moneyFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = amount => Number.isSafeInteger(amount) ? moneyFormat.format(amount / 100) : 'Unavailable';
const date = value => Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : 'Date unavailable';
const title = value => value.replaceAll('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
const options = rows => [...new Set(rows.filter(Boolean))].sort((a,b) => a.localeCompare(b));
const taskStage = row => row.work?.stage ?? row.task?.stage;
const defaults = page => ({ period: page === 'overview' ? 'week' : 'all', city: '', team: '', queue: 'all', kind: '', from: '', to: '' });

function age(at, asOf) {
  const mins = Math.floor((Date.parse(asOf) - Date.parse(at)) / 60000);
  if (!Number.isFinite(mins) || mins < 0) return 'Age unavailable';
  if (!mins) return 'Just now';
  return mins < 60 ? mins + 'm old' : mins < 1440 ? Math.floor(mins / 60) + 'h old' : Math.floor(mins / 1440) + 'd old';
}

// A saved view holds fixed options and opaque hashes. Never persist search text,
// raw location values, owner details, record IDs or results. Recheck live scope on use.
async function hashFilter(key, value) {
  if (!value) return '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key + ':' + value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

function Views({ filters, update, cities, teams, storageKey, dense, setDense }) {
  const [stored, setStored] = useState([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    try {
      const values = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(values)) setStored(values.filter(v => v && Object.hasOwn(periods, v.period) &&
        Object.hasOwn(queues, v.queue) && (!v.kind || Object.hasOwn(kinds, v.kind))).slice(0, 5));
    } catch { setMessage('Saved views unavailable in this browser.'); }
  }, [storageKey]);

  function write(views) {
    localStorage.setItem(storageKey, JSON.stringify(views));
    setStored(views);
  }

  async function add() {
    try {
      const view = { ...filters, city: await hashFilter(storageKey, filters.city), team: await hashFilter(storageKey, filters.team) };
      if (stored.some(item => JSON.stringify(item) === JSON.stringify(view))) return setMessage('This view is already saved.');
      write([...stored, view]);
      setMessage('View saved on this browser.');
    } catch { setMessage('Could not save this view.'); }
  }

  async function apply(view) {
    async function resolve(values, hash) {
      if (!hash) return '';
      const hashes = await Promise.all(values.map(value => hashFilter(storageKey, value)));
      return values[hashes.indexOf(hash)];
    }
    try {
      const city = await resolve(cities, view.city);
      const team = await resolve(teams, view.team);
      if (city === undefined || team === undefined) return setMessage('This city or team is no longer available.');
      update({ ...view, city, team });
      setMessage('Filters applied.');
    } catch { setMessage('Could not apply this view.'); }
  }

  return <details className="op-views">
    <summary>My views{stored.length ? ' (' + stored.length + ')' : ''}</summary>
    <div>
      <label><input type="checkbox" checked={dense} onChange={event => setDense(event.target.checked)}/> Compact results</label>
      <button onClick={add} disabled={stored.length >= 5}>Save current filters</button>
      <small>Up to five views per page on this device. Searches stay private.</small>
      {stored.map((view, index) => <div key={index}>
        <button onClick={() => apply(view)}>{index + 1} · {[view.queue !== 'all' && queues[view.queue], kinds[view.kind],
          view.period === 'custom' ? view.from + ' – ' + view.to : periods[view.period], view.city && 'City', view.team && 'Team'].filter(Boolean).join(' · ')}</button>
        <button aria-label={'Remove saved view ' + (index + 1)} onClick={() => {
          try {
            write(stored.filter((_, n) => n !== index));
            setMessage('Saved view removed.');
          } catch { setMessage('Could not remove this view.'); }
        }}>Remove</button>
      </div>)}
      <small role="status">{message}</small>
    </div>
  </details>;
}

function FilterBar({ records, page, asOf, storageKey, filters, update, dense, setDense }) {
  const cities = options(records.map(row => row.city));
  const teams = options(records.map(row => row.work?.team));
  const today = dateInput(asOf);
  const control = (label, key, values) => <label>{label}
    <select value={filters[key]} onChange={event => update({ ...filters, [key]: event.target.value })}>
      {Object.entries(values).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      {filters[key] && !Object.hasOwn(values, filters[key]) && <option value={filters[key]}>Unavailable</option>}
    </select>
  </label>;
  return <div className="op-filters">
    {control('Period · IST', 'period', periods)}
    {filters.period === 'custom' && ['from', 'to'].map(key => <label key={key}>{title(key)}
      <input type="date" value={filters[key]} max={today} onChange={event => update({ ...filters, [key]: event.target.value })}/></label>)}
    {control('City or area', 'city', { '': 'All areas', ...Object.fromEntries(cities.map(value => [value, value])) })}
    {control('Assigned team', 'team', { '': 'All teams', ...Object.fromEntries(teams.map(value => [value, value])) })}
    {page !== 'overview' && control('Record type', 'kind', { '': 'All types', ...Object.fromEntries(
      options(records.map(row => row.kind)).map(key => [key, kinds[key]])) })}
    <button className="text-button" onClick={() => update(defaults(page))}>Reset</button>
    <Views {...{ storageKey, filters, update, cities, teams, dense, setDense }}/>
  </div>;
}

function Search({ records, searchPhone, onResult, busy }) {
  const [input, setInput] = useState('');
  const [phone, setPhone] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  function reset() {
    setError('');
    onResult(null);
  }
  async function submit(event) {
    event.preventDefault();
    reset();
    if (!phone) {
      const text = input.trim();
      if (!text) return setError('Enter an exact name or reference.');
      onResult(exactRecords(records, text));
      return;
    }
    const normalized = normalizePhone(input);
    if (!normalized) return setError('Enter a 10-digit Indian mobile number.');
    setPending(true);
    try {
      const response = await searchPhone(normalized);
      if (response?.data) onResult(response.data.records);
      else setError(response?.error || 'Could not search. Try again.');
    } finally { setPending(false); }
  }
  return <form className="op-search" onSubmit={submit} autoComplete="off">
    <select aria-label="Search by" disabled={pending || busy} value={phone ? 'phone' : 'text'} onChange={event => {
      setPhone(event.target.value === 'phone'); setInput(''); reset();
    }}><option value="text">Name or ID</option><option value="phone">Mobile number</option></select>
    <input required disabled={pending || busy} aria-label="Exact search" type="search" maxLength={150}
      inputMode={phone ? 'tel' : 'search'} spellCheck="false" autoComplete="off" value={input}
      onChange={event => { setInput(event.target.value); reset(); }}
      placeholder={phone ? 'Indian mobile number' : 'Exact kitchen name, order ID, case ID or transaction reference'}/>
    <button className="primary" type="submit" disabled={pending || busy}>{pending ? 'Searching…' : 'Search'}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function Metric({ metric, active, onSelect }) {
  const { value, previous, count, label } = metric;
  const format = number => count ? number.toLocaleString('en-IN') : money(number);
  const diff = value != null && previous != null ? value - previous : null;
  return <button aria-pressed={active} onClick={onSelect}>
    <span>{label} <span aria-hidden="true">↗</span></span>
    <strong>{value == null ? 'Unavailable' : format(value)}</strong>
    {previous !== undefined && <small data-direction={diff > 0 ? 'up' : diff < 0 ? 'down' : ''}>
      {diff == null ? 'Missing breakdown' : diff === 0 ? 'No change' : (diff > 0 ? '↑ ' : '↓ ') + format(Math.abs(diff))}
    </small>}
  </button>;
}

function TaskEditor({ row, busy, save }) {
  const { work, task } = row;
  const [ownerId, setOwner] = useState(work.ownerId || '');
  const [stage, setStage] = useState(work.stage);
  const [review, setReview] = useState(false);
  if (!work.assignees || !task || (work.stage === 'DONE' && !task.allowDone)) return null;
  const ownerName = work.assignees.find(option => option.id === ownerId)?.name;
  const changed = ownerId !== (work.ownerId || '') || stage !== work.stage;
  if (review) return <div className="op-edit">
    <strong>Confirm task update</strong>
    <p>{work.ownerName || 'Unassigned'} → {ownerName || 'Unassigned'}<br/>{stages[work.stage]} → {stages[stage]}</p>
    <p>This changes the work queue only. Order, payment and review decisions stay unchanged.</p>
    <div><button className="primary" disabled={busy} onClick={async () => {
      if (await save({ action: 'TASK', id: row.id, ownerId: ownerId || null, stage, version: work.version })) setReview(false);
    }}>{busy ? 'Saving…' : 'Confirm update'}</button>
      <button disabled={busy} onClick={() => setReview(false)}>Back</button></div>
  </div>;
  return <div className="op-edit">
    <label>Assign to<select value={ownerId} disabled={busy} onChange={event => setOwner(event.target.value)}>
      <option value="">Unassigned</option>
      {ownerId && !ownerName && <option disabled value={ownerId}>{work.ownerName || 'Previous owner'}</option>}
      {work.assignees.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>Task status<select value={stage} disabled={busy} onChange={event => setStage(event.target.value)}>
      {Object.entries(stages).filter(([key]) => key !== 'DONE' || task.allowDone)
        .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <button disabled={busy || !changed || (ownerId && !ownerName)} onClick={() => setReview(true)}>Review update</button>
  </div>;
}

function Deadline({ row, asOf }) {
  const dueAt = row.task?.dueAt;
  if (!dueAt) return <span>No deadline</span>;
  const late = overdue(row, asOf);
  return <span className={late ? 'op-late' : undefined}>
    {late ? 'Overdue · ' : 'Due '}{date(dueAt)}
  </span>;
}

function Record({ row, asOf, save, openReview, orderAccess, permissions, busy, byId, follow, back, linked }) {
  const links = [...new Set(row.links)].map(id => byId.get(id)).filter(Boolean);
  const events = timeline(row);
  const review = { order:'orders.read', support: 'support.read', application: 'applications.read', kitchen: 'kitchens.read', location: 'locations.read' }[row.kind];
  return <article className="op-record" aria-label="Record details">
    <button className={linked ? 'text-button' : 'text-button op-mobile'} onClick={back}>← {linked ? 'Previous record' : 'Back to results'}</button>
    <div className="op-line"><span>{kinds[row.kind]} · {title(row.status)}</span><span>{age(row.at, asOf)}</span></div>
    <h3>{row.title}</h3>
    <p className="op-ref">{row.sourceId}</p>
    <dl>
      {row.kitchen && <div><dt>Kitchen</dt><dd>{row.kitchen}</dd></div>}
      {row.city && <div><dt>City or area</dt><dd>{row.city}</dd></div>}
      {row.kind === 'support' && row.firstResponseDueAt &&
        <div><dt>{row.firstRespondedAt ? 'First response' : 'First response due'}</dt><dd>{date(row.firstRespondedAt || row.firstResponseDueAt)} IST</dd></div>}
      {row.at && <div><dt>{row.kind === 'order' && row.paid ? 'Paid' : 'Recorded'}</dt><dd>{date(row.at)} IST</dd></div>}
      {[['Amount', row.amountPaise], ['Refunded', row.refundedPaise], ['Qavoo revenue', row.revenuePaise],
        ['Kitchen earnings', row.earningsPaise]].map(([label, amount]) => amount != null &&
          <div key={label}><dt>{label}</dt><dd>{money(amount)}</dd></div>)}
      {!!row.references?.length && <div><dt>References</dt><dd>{row.references.join(' · ')}</dd></div>}
    </dl>
    {row.task && <section>
      <h4>{row.task.reason}</h4>
      <p>{stages[taskStage(row)]} · {row.work?.ownerName || 'Unassigned'}{row.work?.team && ' · ' + row.work.team}</p>
      <Deadline {...{ row, asOf }}/>
      {taskStage(row) !== 'DONE' && <p className="op-next">{row.task.next}</p>}
      {row.work && <TaskEditor key={row.id + '-' + row.work.version} {...{ row, save, busy }}/>}
    </section>}
    {review && permissions.includes(review) && (row.kind !== 'order' || orderAccess(row.kitchenId)) && <button className="op-review" disabled={busy}
      onClick={() => openReview(row.kind, row.sourceId)}>Open {row.kind === 'order' ? 'order' : row.kind === 'support' ? 'support case' : kinds[row.kind].toLowerCase() + ' review'} →</button>}
    {links.length > 0 && <section><h4>Linked records</h4>
      {links.map(item => <button key={item.id} className="op-link" onClick={() => follow(item.id)}>{kinds[item.kind]} · {item.title} · {item.sourceId} →</button>)}
    </section>}
    <section>
      <h4>Timeline · IST</h4>
      {events.length ? <ol>{events.map((event, index) => <li key={index}>
        <strong>{event.label}</strong><time dateTime={event.at}>{date(event.at)}</time>
      </li>)}</ol> : <p>No events available.</p>}
    </section>
  </article>;
}

function Results({ rows, heading, records, asOf, busy, save, openReview, orderAccess, permissions, dense }) {
  const [trail, setTrail] = useState([]);
  const [limit, setLimit] = useState(40);
  const [detail, showDetail] = useState(false);
  const byId = new Map(records.map(row => [row.id, row]));
  const valid = rows.some(row => row.id === trail[0]) && trail.every(id => byId.has(id));
  const selected = valid ? byId.get(trail.at(-1)) : rows[0];
  const anchor = useRef(null);
  const first = useRef(null);
  function focus(ref) {
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.scrollIntoView({ block: 'nearest' }); });
  }
  function follow(id) {
    setTrail(valid ? [...trail, id] : [selected.id, id]);
    showDetail(true);
    focus(anchor);
  }
  function back() {
    if (valid && trail.length > 1) {
      setTrail(trail.slice(0, -1));
      focus(anchor);
    } else {
      showDetail(false);
      focus(first);
    }
  }
  return <div className="op-results" data-detail={detail && valid} data-dense={dense}>
    <div className="op-list" tabIndex={-1} ref={first}>
      <h3 aria-live="polite">{heading} <span>{rows.length}</span></h3>
      {rows.slice(0, limit).map(row => <button key={row.id} aria-pressed={row.id === (valid ? trail[0] : selected.id)}
        onClick={() => { setTrail([row.id]); showDetail(true); focus(anchor); }}>
        <span className="op-line"><span>{kinds[row.kind]} · {age(row.at, asOf)}</span><span>{title(row.status)}</span></span>
        <strong>{row.title}</strong>
        <span className="op-ref">{row.sourceId}</span>
        {row.task ? <>
          <span className="op-task">{row.task.reason} · {stages[taskStage(row)]}</span>
          <span className="op-line"><span>{row.work?.ownerName || 'Unassigned'}</span><Deadline {...{ row, asOf }}/></span>
          {!dense && row.kitchen && <span>{row.kitchen}</span>}
          <span className="op-next">{taskStage(row) === 'DONE' ? row.task.allowDone && row.work?.assignees ? 'View history or reopen task' : 'View history' : row.task.next}</span>
        </> : <span className="op-line"><span>{row.kitchen}</span>{row.amountPaise != null && money(row.amountPaise)}</span>}
      </button>)}
      {rows.length > limit && <button className="text-button" onClick={() => setLimit(limit + 40)}>Show more results</button>}
    </div>
    <div className="op-detail" tabIndex={-1} ref={anchor}>
      {selected && <Record key={selected.id} {...{ row: selected, asOf, save, openReview, orderAccess, permissions,
        busy, byId, follow, back, linked: valid && trail.length > 1 }}/>}
    </div>
  </div>;
}

export function Operations({ data, page, employee, ...props }) {
  const { records, asOf, coverage } = data;
  const key = 'qavoo.ops.' + employee.id;
  const [filters, setFilters] = useState(() => defaults(page));
  const [dense, setCompact] = useState(false);
  const [selection, select] = useState('');
  const [matches, setMatches] = useState(null);
  const results = useRef(null);
  useEffect(() => {
    try { setCompact(localStorage.getItem(key + '.compact') === 'true'); } catch { /* Optional preference */ }
  }, [key]);
  function setDense(next) {
    setCompact(next);
    try { localStorage.setItem(key + '.compact', String(next)); } catch { /* Keep for this session */ }
  }
  function update(next) {
    setFilters(next);
    select('');
  }
  function drill(label) {
    select(label);
    requestAnimationFrame(() => { results.current?.focus(); results.current?.scrollIntoView({ block: 'start' }); });
  }

  if (!['orders', 'disputes', 'payouts', 'kitchens', 'applications', 'locations', 'support'].some(source => coverage[source])) {
    return <p className="op-empty" role="status">No records are available with your current permissions. Ask an administrator to grant access to at least one source in your assigned area.</p>;
  }
  const overview = page === 'overview';
  const searching = page === 'search';
  const range = windowFor(asOf, filters);
  const scoped = inScope(records, filters);
  const visible = recordsInWindow(scoped, range).filter(row => !filters.kind || row.kind === filters.kind);
  const metrics = overview ? compareMetrics(scoped, coverage, range) : [];
  const cards = overview ? attentionRows(visible, coverage, employee.id, asOf) : [];
  const card = [...metrics, ...cards].find(item => item.label === selection);
  const queuesByKey = new Map();
  if (page === 'tasks') {
    for (const queue of Object.keys(queues)) queuesByKey.set(queue, queueRecords(visible, queue, employee.id, asOf));
  }
  const heading = overview ? card?.label || 'Open tasks' : searching ? 'Search results' : queues[filters.queue];
  const rows = overview ? card?.rows || queueRecords(visible, 'all', employee.id, asOf)
    : searching ? visible.filter(row => matches?.has(row.id)) : queuesByKey.get(filters.queue);
  const sorted = rows.slice().sort(searching || metrics.includes(card)
    ? (a, b) => Date.parse(b.at) - Date.parse(a.at) : byDeadline);
  const resultKey = JSON.stringify([page, filters, selection]);
  return <div className="operations">
    {searching && <Search records={records} onResult={items => setMatches(items && new Set(items.map(item => item.id)))}
      searchPhone={props.searchPhone} busy={props.busy}/>}
    <FilterBar {...{ page, records, asOf, dense, setDense, filters, update, storageKey: key + '.' + page }}/>
    <div className="op-context">
      <span>Updated {date(asOf)} IST · Within your access</span>
      {range && <span>Paid date for paid orders · Record date for other activity</span>}
    </div>
    {range?.invalid ? <p role="alert">Choose a valid date range ending today or earlier.</p> : <>
      {overview && <>
        {!!metrics.length && <>
          <div className="op-metrics">{metrics.map(metric => <Metric key={metric.label} metric={metric}
            active={selection === metric.label} onSelect={() => drill(metric.label)}/>)}</div>
          <p className="op-note">{range && 'Change from the previous ' + (range.end - range.start + 1 === 1 ? 'day' : (range.end - range.start + 1) + ' days') + '. '}
            {coverage.financials && !coverage.partialFinancials && 'Value includes completed orders only. '} {coverage.financials && !coverage.partialFinancials && 'Revenue and earnings include recorded refunds on those orders.'}</p>
        </>}
        {coverage.partialFinancials && <p className="op-note">Financial totals unavailable for the full selection. Payment queues cover only kitchens you can access.</p>}
        <h2>Needs attention</h2>
        <div className="op-attention">{cards.map(item => <button key={item.label} aria-pressed={selection === item.label}
          onClick={() => drill(item.label)}><span>{item.label}</span><strong>{item.rows.length}</strong></button>)}</div>
        {coverage.financials && <p className="op-note">Local payment failures only. Expired checkouts are tracked separately.</p>}
        {selection && <button className="text-button" onClick={() => select('')}>← Show all open tasks</button>}
      </>}
      {page === 'tasks' && <nav aria-label="Task queues" className="op-queues">
        {[...queuesByKey].map(([key, items]) => <button key={key} aria-pressed={filters.queue === key}
          onClick={() => update({ ...filters, queue: key })}>{queues[key]} <span>{items.length}</span></button>)}
      </nav>}
      <section ref={results} tabIndex={-1} className="op-target">
        {rows.length ? <Results key={resultKey} rows={sorted} {...{ records, heading, asOf, dense }} {...props}/>
          : <p className="op-empty" role="status">{searching && !matches
            ? 'Search by exact kitchen name, order ID, case ID, transaction reference or mobile number.'
            : 'No matches for ' + heading.toLowerCase() + ' in this view.'}</p>}
      </section>
    </>}
  </div>;
}
