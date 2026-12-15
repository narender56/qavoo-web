'use client';

import { useEffect, useRef, useState } from 'react';
import { Queue } from './reviews';
import { Staff } from './staff';

const pages = {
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

async function request(view, body) {
  try {
    const response = await fetch('/admin/api' + (body ? '' : '?view=' + view), {
      cache: 'no-store',
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const data = await response.json();
    if (response.ok) return { data };
    return { error: data.error, status: response.status };
  } catch {
    return { error: 'Could not reach the local service. Check the connection and retry.' };
  }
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
        <span className="env">Local workspace</span>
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
    (grant.scope.type === 'KITCHEN' && /^(kitchens|locations)\./.test(permission)))));
}

function accessible(session) {
  const permissions = visiblePermissions(session);
  const has = key => permissions.includes(key);
  return [
    ...(['applications.read','kitchens.read','locations.read'].some(has) ? ['reviews'] : []),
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
  const [compact, collapse] = useState(false);
  const sequence = useRef(0);

  function clear(message = '') {
    sequence.current++;
    setSession(null);
    setData(null);
    setPage('');
    setError(message);
    setNotice('');
    setBusy(false);
  }

  async function load(next, initial = false) {
    const id = ++sequence.current;
    setBusy(true);
    setError('');
    if (next !== page) {
      setNotice('');
      setData(null);
    }
    const identity = await request('session');
    if (sequence.current !== id) return;
    if (!identity.data) return clear(initial && identity.status === 401 ? '' : identity.error);
    const allowed = accessible(identity.data);
    const active = allowed.includes(next) ? next : allowed[0];
    setSession(identity.data);
    setPage(active);
    if (!active) {
      setData(null);
      setBusy(false);
      return;
    }
    const result = await request(active === 'roles' ? 'staff' : active);
    if (sequence.current !== id) return;
    if (result.status === 401) return clear(result.error);
    setData(result.data);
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
      setError(result.error);
      setBusy(false);
      return null;
    }
    setNotice(body.action === 'APPROVE' && body.type === 'applications'
      ? 'Kitchen approved. Orders stay paused until the partner opens the kitchen.' : 'Changes saved.');
    await load(page);
    return result.data;
  }

  useEffect(() => { load('', true); return () => { sequence.current++; }; }, []);

  // Recheck visible records when a tab regains focus or a temporary assignment expires.
  useEffect(() => {
    if (!session || busy) return;
    let cancelled = false;
    async function validate() {
      if (document.hidden) return;
      const result = await request('session');
      if (cancelled) return;
      if (result.status === 401) clear(result.error);
      else if (result.data && (result.data.employee.id !== session.employee.id ||
        JSON.stringify(result.data.grants) !== JSON.stringify(session.grants))) {
        setData(null);
        load('');
      }
    }
    const timer = setInterval(validate, 30000);
    window.addEventListener('focus', validate);
    return () => { cancelled = true; clearInterval(timer); window.removeEventListener('focus', validate); };
  }, [session, busy]);

  if (!session) return <div className="admin">{busy ? <p className="admin-check" role="status">Checking access…</p>
    : <Login message={error} signedIn={() => load('')}/>}</div>;

  const { employee, grants } = session;
  const permissions = visiblePermissions(session);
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
        <span className="env">Local workspace</span>
        <span className="session-id">{employee.email}
          {session.session && <small>{session.session.activeCount} active {session.session.activeCount === 1 ? 'session' : 'sessions'} · This session ends at {new Date(session.session.expiresAt).toLocaleTimeString('en-IN', {hour:'numeric',minute:'2-digit'})}</small>}
        </span>
        <button disabled={busy} onClick={async () => {
          setBusy(true);
          const result = await request(null, {action:'LOGOUT'});
          clear(result.error || '');
        }}>Sign out</button>
      </div>
      <div className="work-body" aria-busy={busy}>
        <div className="review-row"><h1>{title}</h1>
          <button className="reload" disabled={busy} onClick={() => {setNotice(''); load(page);}}>
            <Icon path="M20 6v5h-5M20 11a8 8 0 1 0-1 6"/>{busy ? 'Updating…' : 'Refresh'}
          </button>
        </div>
        {notice && <p className="review-success" role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {!page && <p>No sections are assigned. Ask your administrator to check your access.</p>}
        {data && (page === 'reviews' ? <Queue key={permissions.join()} data={data} busy={busy} save={save} permissions={permissions}/>
          : page === 'audit' ? <Audit events={data.events}/>
          : <Staff key={page} page={page} session={session} data={data} busy={busy} save={save}/>)}
      </div>
    </div>
  </div>;
}
