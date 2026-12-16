'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { affected, pollWorkspace, workspaceFetch } from '../../lib/workspace-status.mjs';
import { Customers, Closures } from './customers';
import { Support } from './support';
import { canViewOrders } from '../../lib/orders.mjs';
import { canViewFinance } from '../../lib/finance.mjs';
import { Commercial } from './commercial';
import { canPublishView } from '../../lib/publishing.mjs';
import { Publishing } from './publishing';
import { Settlements } from './settlements';
import { Finance } from './finance';
import { Orders } from './orders';
import { Operations } from './operations';
import { Controls } from './controls';
import { Queue } from './reviews';
import { Staff } from './staff';
import { canViewFleet } from '../../lib/fleet.mjs';
import { Fleet } from './fleet';
import { canMonitor } from '../../lib/monitoring.mjs';
import { Monitoring } from './monitoring';

const operationPages = ['overview', 'tasks', 'search'];
const unavailableOrders = {orders:[],incomplete:true};
const pages = {
  overview: { title: 'Overview', path: 'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z' },
  tasks: { title: 'My tasks', path: 'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 13l3 3 5-6' },
  search: { title: 'Search', path: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6' },
  orders: { title: 'Orders', path: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h6' },
  monitoring: { title: 'Monitoring', path: 'M3 4h18v14H3zM4 13h4l2-5 3 8 2-4h5M9 22h6' },
  fleet: { title: 'Fleet', path: 'M3 17h3m12 0h3v-4l-3-4h-5V5H3zM6 17a2 2 0 1 0 4 0M14 17a2 2 0 1 0 4 0' },
  pricing: { title: 'Pricing', path: 'M3 3h9l9 9-9 9-9-9zM8 8h.1M9 10l1-1' },
  setup: { title: 'Setup services', path: 'M3 7h18v13H3zM8 7V4h8v3M3 12h18M10 12v2h4v-2' },
  settlements: { title: 'Settlements', path: 'M3 8h18M4 8l8-5 8 5m-14 3v6m6-6v6m6-6v6M3 20h18' },
  finance: { title: 'Finance', path: 'M3 5h18v14H3zM7 15l3-3 3 2 4-5M8 9h1' },
  publishing: { title: 'Publishing', path: 'M4 20h16M8 16h8M12 3v10M8 7l4-4 4 4' },
  customers: { title: 'Customers', path: 'M12 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10M3 22v-2a7 6 0 0 1 7-6h4a7 6 0 0 1 7 6v2' },
  closures: { title: 'Account requests', path: 'M4 3h16v18H4zM8 8h8M8 12h8M8 16h4' },
  support: { title: 'Support desk', path: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4zM7 8h10M7 12h7' },
  controls: { title: 'Kitchen setup', path: 'M3 4h18v16H3zM7 9h10M7 14l3 3 6-6' },
  reviews: { title: 'Kitchen reviews', path: 'M3 9l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 12v9h14v-9M10 21v-6h4v6' },
  staff: { title: 'Employees', path: 'M15 20v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a3 3 0 0 1 0 6M18 14q4 1 3 6' },
  roles: { title: 'Roles & permissions', path: 'M12 2l9 4v5c0 6-5 9-9 11-4-2-9-5-9-11V6zM8 11l3 3 5-5' },
  audit: { title: 'Audit log', path: 'M3 10a9 9 0 1 1 1 6M3 4v6h6M12 7v5l3 2' },
};

function Icon({ path }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>;
}

function Brand() {
  return <a href="/" className="admin-brand" aria-label="Qavoo home"><span/>Admin</a>;
}

function request(view, body, signal) {
  return workspaceFetch('/admin/api' + (body ? '' : '?view=' + view),body,signal);
}

function Login({ signedIn, message }) {
  const [activate, setActivate] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState(message);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  function reset() {
    setError('');
    if (challenge) setChallenge(null);
    else setActivate(!activate);
  }
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    if (target) setReview(target);
    const action = challenge ? (activate ? 'FINISH' : 'MFA') : (activate ? 'START' : 'LOGIN');
    const { data, error } = await request(null, {
      action, ...values, challengeToken: challenge?.challengeToken, confirmationToken: challenge?.confirmationToken,
    });
    if (error) setError(error);
    else if (data.signedIn) return signedIn();
    else setChallenge(data);
    setBusy(false);
  }
  return <div className="access">
    <div><Brand/>
      <section>
        <span className="env">Staff workspace</span>
        <h1>{challenge ? 'Verify your identity' : activate ? 'Activate invitation' : 'Staff sign in'}</h1>
        <p>{challenge ? 'Enter a fresh six-digit code from your authenticator app.' : activate
          ? 'Use the single-use invitation code from your administrator.' : 'Use your Qavoo employee account to continue.'}</p>
        <form key={challenge ? 'verify' : activate ? 'activate' : 'login'} method="post" onSubmit={submit}>
          {challenge ? <>
            {activate && <div className="setup-key">Add a time-based account in your authenticator with this setup key.
              <code>{challenge.secret}</code></div>}
            <label>Verification code<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
              autoComplete="one-time-code" placeholder="000000" autoFocus/></label>
          </> : <>
            {activate ? <label>Invitation code<input name="inviteToken" required autoComplete="off" spellCheck="false" autoFocus/></label>
              : <label>Work email<input type="email" name="email" required autoComplete="username" value={email}
                onChange={event => setEmail(event.target.value)} autoFocus/></label>}
            <label>{activate ? 'New password' : 'Password'}
              <input name="password" type="password" maxLength={128} required minLength={activate ? 16 : 1}
                autoComplete={activate ? 'new-password' : 'current-password'}/>
              {activate && <small>Use 16 to 128 characters.</small>}
            </label>
          </>}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Checking…' : challenge ? 'Verify and sign in' : activate ? 'Set up authenticator' : 'Continue'}
          </button>
          <button type="button" className="text-button" disabled={busy} onClick={reset}>
            {challenge ? 'Start again' : activate ? 'Back to sign in' : 'Activate invitation'}
          </button>
        </form>
      </section>
      <p className="access-help">Lost access? Contact your workspace administrator.</p>
    </div>
  </div>;
}

function EventDetails({ detail }) {
  const values = value => Object.entries(value).map(([field, item]) =>
    <div key={field}><dt>{field}</dt><dd>{Array.isArray(item) ? item.map(entry =>
      typeof entry === 'string' ? entry : [entry.roleId,entry.scope?.type,entry.scope?.id,entry.expiresAt].filter(Boolean).join(' · ')
    ).join(', ') : String(item ?? 'None')}</dd></div>);
  return <details>
    <summary>View changes</summary>
    {detail.before && <><b>Before</b><dl>{values(detail.before)}</dl></>}
    {detail.after ? <><b>After</b><dl>{values(detail.after)}</dl></> : <dl>{values(detail)}</dl>}
  </details>;
}

function Audit({ events }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const items = events.filter(row => (!filter || row.action === filter) &&
    [row.actorName, row.actorId, row.targetId, row.action].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="event-log">
    <p>Most recent 100 events within your access scope · Times shown in your local time zone</p>
    <div className="review-filters">
      <input type="search" placeholder="Search by employee, action or record ID" aria-label="Search audit log"
        value={search} onChange={event => setSearch(event.target.value)}/>
      <select aria-label="Filter by action" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">All actions</option>
        {[...new Set(events.map(row => row.action))].map(item => <option key={item}>{item}</option>)}
      </select>
    </div>
    {items.map(row => <article key={row.id}>
      <div><strong>{row.action.replace(/[._]/g, ' ')}</strong><span>{row.actorName || row.actorId || 'System'}</span></div>
      <div><span>{row.targetId}</span><time>{new Date(row.at).toLocaleString('en-IN')}</time></div>
      <span className="review-badge" data-status={row.action.includes('denied') ? 'DENIED' : 'APPROVED'}>{row.targetType}</span>
      {row.detail && <EventDetails detail={row.detail}/>}
    </article>)}
    {!items.length && <p className="review-empty">No matching activity</p>}
  </section>;
}

function visiblePermissions(session) {
  return session.permissions.filter(permission => session.grants.some(grant =>
    grant.permissions.includes(permission) && (grant.scope.type === 'GLOBAL' ||
    permission === 'audit.read' ||
    (grant.scope.type === 'DEPARTMENT' && permission === 'staff.read') ||
    (grant.scope.type === 'KITCHEN' && /^(kitchens|locations|operations|orders|payments|disputes|payouts|support|setup)\./.test(permission)))));
}

function accessible(session) {
  const permissions = visiblePermissions(session);
  const has = key => permissions.includes(key);
  return [
    ...(has('operations.read') ? operationPages : []),
    ...(['applications.read','kitchens.read','locations.read'].some(has) ? ['reviews'] : []),
    ...(has('kitchens.read') ? ['controls'] : []),
    ...(canViewOrders(session.grants) ? ['orders'] : []),
    ...(canMonitor(session.grants) ? ['monitoring'] : []),
    ...(canViewFleet(session.grants) ? ['fleet'] : []),
    ...(canViewFinance(session.grants) ? ['finance','settlements'] : []),
    ...(canPublishView(session.grants) ? ['publishing'] : []),
    ...(has('pricing.read') ? ['pricing'] : []),
    ...(has('setup.read') ? ['setup'] : []),
    ...(has('customers.read') ? ['customers'] : []),
    ...(has('customers.closure') ? ['closures'] : []),
    ...(has('support.read') || has('support.assigned') || has('support.sla') ? ['support'] : []),
    ...(has('staff.read') ? ['staff', 'roles'] : []),
    ...(has('audit.read') ? ['audit'] : []),
  ];
}

export function Dashboard() {
  const [session, setSession] = useState(null);
  const [page, setPage] = useState('');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [stale, markStale] = useState(false);
  const [compact, collapse] = useState(false);
  const sequence = useRef(0);
  const retry = useRef(null);
  const monitorTitle = useRef(null);
  const [review, setReview] = useState(null);

  function openReview(kind, id) {
    if (kind === 'order') return openOrder(id);
    if (kind === 'support') return openSupport(id);
    const section = {application:'applications',location:'requests',kitchen:'kitchens'}[kind];
    if (section) load('reviews', false, { section, id });
  }

  function openOrder(id) {
    load('orders', false, { section: 'orders', id });
  }

  function openBankMatch(reference) {
    load('finance', false, { section:'reconciliation', reference });
  }

  function openSupport(id) {
    load('support', false, { section: 'support', id });
  }

  async function searchPhone(phone, type) {
    const id = sequence.current;
    const result = await request(null, type === 'customers' ? {type, action:'SEARCH', phone} : {action:'PHONE_SEARCH', phone});
    if (id !== sequence.current) return { error:'The workspace changed. Search again.' };
    if (result.status === 401) clear(result.error);
    return result;
  }

  const clear = useCallback((message = '') => {
    sequence.current++;
    setSession(null);
    setData(null);
    setPage('');
    setError(message);
    markStale(false);
    setNotice('');
    setBusy(false);
  },[]);

  async function load(next, initial = false, target = null) {
    const id = ++sequence.current;
    retry.current = {next,target};
    setBusy(true);
    setError('');
    if (next !== page) {
      setReview(target);
      setNotice('');
      setData(null);
    }
    const identity = await request('session');
    if (sequence.current !== id) return;
    if (!identity.data) {
      if (!session || identity.status === 401 || identity.status === 403) {
        return clear(initial && identity.status === 401 ? '' : identity.error);
      }
      setError(identity.error);
      markStale(true);
      if (next === 'orders' && target?.id && accessible(session).includes('orders')) {
        setPage(next);
        setData(unavailableOrders);
      }
      setBusy(false);
      return;
    }
    const allowed = accessible(identity.data);
    const active = allowed.includes(next) ? next : allowed[0];
    setSession(identity.data);
    setPage(active);
    if (!active) {
      setData(null);
      setBusy(false);
      return;
    }
    const result = await request(operationPages.includes(active) ? 'operations'
      : active === 'roles' ? 'staff' : active === 'fleet' ? 'fleet&stage=ACTIVE' : active);
    if (sequence.current !== id) return;
    if (result.status === 401) return clear(result.error);
    if (result.data) {
      setData(result.data);
      markStale(false);
    } else {
      if (result.status === 403) setData(null);
      else if (active === 'orders' && target?.id && active !== page) setData(unavailableOrders);
      markStale(true);
    }
    setError(result.error);
    setBusy(false);
  }

  async function save(body) {
    setBusy(true);
    setError('');
    setNotice('');
    const result = await request(null, body);
    if (result.status === 401) { clear(result.error); return null; }
    if (result.error) {
      if (affected(result)) markStale(true);
      setError(result.error + (affected(result) ? ' Outcome unverified. Refresh this record before repeating the action.' : ''));
      setBusy(false);
      return null;
    }
    setNotice(body.action === 'SYNC_CONTACTS'
      ? result.data.remaining ? 'Website requests still waiting · ' + result.data.remaining : 'All queued requests synced.'
      : body.action === 'REVIEW_CLOSURE' ? 'Review recorded. No data erased.'
      : body.action === 'APPROVE' && body.type === 'applications'
      ? 'Kitchen approved. Orders stay paused until setup, activation and opening.' : 'Changes saved.');
    await load(page);
    return result.data;
  }

  useEffect(() => { load('', true); return () => { sequence.current++; }; }, []);
  useEffect(() => {
    if (page === 'monitoring' && data && !busy) monitorTitle.current?.focus();
  },[page,data,busy]);

  // Recheck visible records when a tab regains focus or a temporary assignment expires.
  useEffect(() => {
    if (!session || busy) return;
    async function validate(signal) {
      const result = await request('session',null,signal);
      if (signal.aborted) return;
      if (result.status === 401) clear(result.error);
      else if (result.data && (result.data.employee.id !== session.employee.id ||
        JSON.stringify(result.data.grants) !== JSON.stringify(session.grants))) {
        setData(null);
        load('');
      }
      return result;
    }
    return pollWorkspace(validate,30000);
  }, [session, busy, clear]);

  if (!session) return <div className="admin">{busy ? <p className="admin-check" role="status">Checking access…</p>
    : <Login message={error} signedIn={() => load('')}/>}</div>;

  const { employee, grants } = session;
  const permissions = visiblePermissions(session);
  const orderAccess = kitchenId => canViewOrders(grants,kitchenId);
  const title = pages[page]?.title || 'Your workspace';
  return <div className="admin workspace" data-compact={compact}>
    <aside className="side">
      <div><Brand/><button className="fold" aria-label="Collapse navigation" aria-pressed={compact}
        onClick={() => collapse(!compact)}><Icon path="M3 4h18v16H3zM9 4v16"/></button></div>
      <nav aria-label="Staff workspace">
        {accessible(session).map(key => <button key={key} title={pages[key].title} aria-label={pages[key].title}
          disabled={busy} aria-current={page === key ? 'page' : undefined} onClick={() => load(key)}>
          <Icon path={pages[key].path}/><span>{pages[key].title}</span>
        </button>)}
      </nav>
      <div className="identity"><b>{employee.name[0]}</b><span>{employee.name}<small>{grants.map(g => g.roleId).join(' · ') || 'No role'}</small></span></div>
    </aside>
    <div className="work-panel">
      <div className="admin-bar">
        <span className="env">Staff workspace</span>
        <span className="session-id">{employee.email}
          {session.session && <small>{session.session.activeCount} active {session.session.activeCount === 1 ? 'session' : 'sessions'} · This session ends at {new Date(session.session.expiresAt).toLocaleTimeString('en-IN', {timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'})} IST</small>}
        </span>
        <button disabled={busy} onClick={async () => {
          setBusy(true);
          const result = await request(null, {action:'LOGOUT'});
          clear(result.error || '');
        }}>Sign out</button>
      </div>
      <div className="work-body" aria-busy={busy}>
        <div className="review-row"><h1 ref={page === 'monitoring' ? monitorTitle : null}
          tabIndex={page === 'monitoring' ? -1 : undefined}>{title}</h1>
          {!['finance','settlements','setup','pricing','publishing','fleet','monitoring'].includes(page) && <button className="reload" disabled={busy} onClick={() => {setNotice(''); load(page);}}>
            <Icon path="M20 6v5h-5M20 11a8 8 0 1 0-1 6"/>{busy ? 'Updating…' : 'Refresh'}
          </button>}
        </div>
        {notice && <p className="review-success" role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {stale && <div role="status"><p>{data ? 'Showing the last confirmed figures and records. They may be incomplete or out of date.'
          : 'Current figures and records are unavailable.'}</p><button disabled={busy} onClick={() => {
            const {next,target} = retry.current ?? {next:page};
            load(next,false,target);
          }}>Check current {data ? 'status' : 'records'}</button></div>}
        {!page && <p>No sections are assigned. Ask your administrator to check your access.</p>}
        {data && (operationPages.includes(page) ? <Operations key={employee.id + page} data={data} page={page}
          busy={busy || stale} save={save} employee={employee} permissions={permissions} searchPhone={searchPhone} openReview={openReview} orderAccess={orderAccess}/>
          : page === 'orders' ? <Orders key={employee.id} {...{ data, busy, request, clear, openSupport, target:review }}/>
          : page === 'monitoring' ? <Monitoring key={employee.id} {...{data,busy,request,clear}}/>
          : page === 'fleet' ? <Fleet key={employee.id} {...{ data, busy, request, clear, openOrder, orderAccess }}/>
          : ['setup','pricing'].includes(page) ? <Commercial key={page + employee.id} type={page} {...{ data, busy, request, clear }}/>
          : page === 'settlements' ? <Settlements key={employee.id} {...{ data, busy, request, clear, openOrder, orderAccess, openBankMatch }}/>
          : page === 'finance' ? <Finance key={employee.id} target={review} {...{ data, busy, request, clear, openOrder, orderAccess }}/>
          : page === 'publishing' ? <Publishing key={employee.id} {...{ data, busy, request, clear }}/>
          : page === 'customers' ? <Customers {...{ data, save, searchPhone, openSupport, openOrder, orderAccess, permissions }} busy={busy || stale}/>
          : page === 'closures' ? <Closures {...{ data, save }} busy={busy || stale}/>
          : page === 'support' ? <Support {...{ data, save, employee, openOrder, orderAccess, target:review }} busy={busy || stale}/>
          : page === 'controls' ? <Controls data={data} busy={busy || stale} save={save}/>
          : page === 'reviews' ? <Queue target={review} key={permissions.join()} data={data} busy={busy || stale} save={save} permissions={permissions}/>
          : page === 'audit' ? <Audit events={data.events}/>
          : <Staff key={page} page={page} session={session} data={data} busy={busy || stale} save={save}/>)}
      </div>
    </div>
  </div>;
}
