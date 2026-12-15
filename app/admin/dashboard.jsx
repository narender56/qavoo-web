'use client';

import { useEffect, useState } from 'react';
import { googleMapLink } from '../../lib/map-link.mjs';

const sections = {
  applications: { label: 'Applications', statuses: ['PENDING', 'APPROVED', 'REJECTED'] },
  requests: { label: 'Location changes', statuses: ['PENDING', 'APPROVED', 'REJECTED'] },
  kitchens: { label: 'Kitchens', statuses: ['APPROVED', 'SUSPENDED'] },
};
const confirmations = { APPROVE: 'Confirm approval', REJECT: 'Confirm rejection', SUSPEND: 'Confirm suspension', REINSTATE: 'Restore access' };
const decisions = { APPROVE: 'Approve', REJECT: 'Reject', SUSPEND: 'Suspend', REINSTATE: 'Reinstate' };
const formatDate = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});

async function request(body) {
  try {
    const response = await fetch('/admin/api', {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const data = await response.json();
    if (response.ok) return { data };
    return { error: data.error, signedOut: response.status === 401 };
  } catch {
    return { error: 'Could not reach the dashboard. Check the connection and retry.' };
  }
}

function MapLink({ query, children = 'View map' }) {
  return <a target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)}>{children} ↗</a>;
}

function Badge({ status }) {
  return <span className="review-badge" data-status={status}>{status.toLowerCase()}</span>;
}

function Details({ label, children }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function Pin({ row }) {
  return row.latitude != null && row.longitude != null
    ? <MapLink query={row.latitude + ',' + row.longitude}>{row.latitude}, {row.longitude}</MapLink> : 'No pin supplied';
}

function Decision({ row, section, save, busy }) {
  const [action, choose] = useState('');
  const [pin, setPin] = useState({ latitude: row.latitude ?? '', longitude: row.longitude ?? '' });
  const [verified, verify] = useState(false);
  const kitchen = section === 'kitchens';
  const application = section === 'applications';
  const approving = action === 'APPROVE';
  const needsReason = action === 'REJECT' || action === 'SUSPEND';
  const choices = kitchen ? [row.status === 'APPROVED' ? 'SUSPEND' : 'REINSTATE'] : ['APPROVE', 'REJECT'];
  const pinValid = Object.values(pin).every(v => String(v).trim() && Number.isFinite(Number(v)))
    && Math.abs(pin.latitude) <= 90 && Math.abs(pin.longitude) <= 180;

  if (!kitchen && row.status !== 'PENDING') return null;
  if (!action) return (
    <div className="review-buttons">
      {choices.map(option => <button key={option} disabled={busy}
        className={['APPROVE', 'REINSTATE'].includes(option) ? 'primary' : 'negative'}
        onClick={() => choose(option)}>{decisions[option]}</button>)}
    </div>
  );

  function submit(event) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason');
    save({
      id: kitchen ? row.kitchenId : row.id,
      type: section === 'requests' ? 'location-requests' : section,
      action, ...(needsReason && { reason }), ...(approving && { verified }),
      ...(approving && application && { latitude: Number(pin.latitude), longitude: Number(pin.longitude) }),
    });
  }

  return (
    <form className="review-decision" onSubmit={submit}>
      <h3>{decisions[action]} {application ? 'application' : kitchen ? 'kitchen access' : 'location change'}?</h3>
      {kitchen && <p>{action === 'SUSPEND' ? 'The partner will lose access and the kitchen will stop receiving new orders.' : 'The partner will be able to sign in again. Orders stay paused until the partner reopens the kitchen.'}</p>}
      {needsReason && (
        <label>Reason (10–300 characters)
          <textarea name="reason" required minLength={10} maxLength={300} rows={3} />
        </label>
      )}
      {approving && application && (
        <>
          <p>Check the address in Google Maps and enter the coordinates of the kitchen entrance.</p>
          <div className="review-pin">
            {['latitude', 'longitude'].map((key, index) => (
              <label key={key}>{index === 0 ? 'Latitude' : 'Longitude'}
                <input required type="number" step="any" min={index === 0 ? -90 : -180} max={index === 0 ? 90 : 180}
                  value={pin[key]} onChange={event => {
                    setPin({ ...pin, [key]: event.target.value });
                    verify(false);
                  }} />
              </label>
            ))}
          </div>
          {pinValid && <MapLink query={pin.latitude + ',' + pin.longitude}>Check entered pin</MapLink>}
        </>
      )}
      {approving && (
        <label className="check">
          <input type="checkbox" required checked={verified} onChange={event => verify(event.target.checked)} />
          {application ? 'I verified the applicant’s phone number, kitchen address and map pin.' : 'I verified the new address and map pin. This will replace the current location.'}
        </label>
      )}
      <div className="review-buttons">
        <button className={needsReason ? 'negative' : 'primary'} type="submit"
          disabled={busy || (approving && (!verified || !pinValid))}>
          {busy ? 'Saving…' : confirmations[action]}
        </button>
        <button type="button" disabled={busy} onClick={() => { choose(''); verify(false); }}>Cancel</button>
      </div>
    </form>
  );
}

function Inspector({ row, section, busy, save }) {
  const application = section === 'applications';
  const location = section === 'requests';
  const kitchen = section === 'kitchens';
  return (
    <article className="review-inspector">
      <div className="review-row"><h2>{row.title}</h2><Badge status={row.status} /></div>
      <p className="review-id">{row.id || row.kitchenId}</p>
      <dl>
        {row.createdAt && <Details label="Submitted">{formatDate.format(new Date(row.createdAt))} IST{row.source && ' · ' + row.source}</Details>}
        {application && <>
          <Details label="Applicant">{row.name}<br/>{row.email}</Details>
          <Details label="Cuisine">{row.cuisine}</Details>
          <Details label="FSSAI">{row.fssai || 'Not supplied'}</Details>
        </>}
        {(row.phone || row.current?.phone) && <Details label="Phone">{row.phone || row.current.phone}</Details>}
        {location && row.current && <Details label="Current address">{row.current.address}<br/><Pin row={row.current}/></Details>}
        <Details label={location ? 'Requested address' : 'Kitchen address'}>
          {row.address}{row.locality && <><br/>{row.locality}</>}<br/>
          <MapLink query={[row.address, row.locality].filter(Boolean).join(', ')}>Find address</MapLink>
          {googleMapLink(row.mapLink) && <> · <a target="_blank" rel="noreferrer" href={row.mapLink}>Submitted map ↗</a></>}
        </Details>
        <Details label={kitchen ? 'Map pin' : 'Submitted pin'}><Pin row={row}/></Details>
        {row.approvedLatitude != null && <Details label="Approved pin"><Pin row={{ latitude: row.approvedLatitude, longitude: row.approvedLongitude }}/></Details>}
        {row.decidedAt && <Details label="Reviewed">{formatDate.format(new Date(row.decidedAt))} IST</Details>}
        {kitchen && <Details label="Delivery radius">{row.deliveryRadiusKm} km</Details>}
        {location && <Details label="Request reason">{row.reason}</Details>}
        {row.decisionReason && <Details label="Review note">{row.decisionReason}</Details>}
      </dl>
      <Decision row={row} section={section} busy={busy} save={save}/>
    </article>
  );
}

function Queue({ data, busy, save }) {
  const [section, setSection] = useState('applications');
  const [status, setStatus] = useState('PENDING');
  const [search, setSearch] = useState('');
  const [selection, select] = useState('');
  const kitchens = new Map(data.kitchens.map(row => [row.kitchenId, row]));
  const rows = data[section]
    .filter(row => !status || row.status === status)
    .map(row => {
      const current = kitchens.get(row.kitchenId);
      return { ...row, current, title: row.kitchen || current?.name || row.kitchenId, key: row.id || row.kitchenId };
    })
    .filter(row => [row.title, row.name, row.email, row.phone, row.current?.phone, row.key, row.locality, row.address]
      .join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => section === 'kitchens' ? a.title.localeCompare(b.title) : new Date(b.createdAt) - new Date(a.createdAt));
  const active = rows.find(row => row.key === selection) || rows[0];

  return <>
    <nav className="review-sections" aria-label="Review queues">
      {Object.entries(sections).map(([key, { label }]) => (
        <button key={key} aria-pressed={section === key} disabled={busy} onClick={() => {
          setSection(key); setStatus(key === 'kitchens' ? '' : 'PENDING'); setSearch(''); select('');
        }}>
          {label}<span>{key === 'kitchens' ? data.kitchens.length : data[key].filter(row => row.status === 'PENDING').length}</span>
        </button>
      ))}
    </nav>
    <div className="review-workspace">
      <section className="review-list" aria-label={sections[section].label}>
        <div className="review-filters">
          <input type="search" aria-label="Search records" placeholder="Search name, phone or ID" value={search}
            disabled={busy} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Filter by status" disabled={busy} value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {sections[section].statuses.map(value => <option value={value} key={value}>{value[0] + value.slice(1).toLowerCase()}</option>)}
          </select>
        </div>
        <div className="review-scroll">
          {rows.map(row => (
            <button key={row.key} disabled={busy} onClick={() => select(row.key)} aria-pressed={row === active}>
              <span className="review-row"><strong>{row.title}</strong><Badge status={row.status}/></span>
              <span>{row.locality || row.address}</span>
              <small>{row.createdAt ? formatDate.format(new Date(row.createdAt)) + ' IST' : row.phone || row.kitchenId}</small>
            </button>
          ))}
        </div>
      </section>
      {active ? <Inspector key={section + active.key + active.status} row={active} section={section} busy={busy} save={save}/>
        : <div className="review-empty"><h2>{search ? 'No matching records' : 'No ' + (status ? status.toLowerCase() + ' ' : '') + sections[section].label.toLowerCase()}</h2>
          <p>{search || status ? 'Try another search or status.' : 'Refresh to check for updates.'}</p></div>}
    </div>
  </>;
}

export function Dashboard() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [authenticated, setAuthenticated] = useState(false);

  async function update(body) {
    setBusy(true);
    setError('');
    setNotice('');
    let result = await request(body);
    if (body && result.data) {
      if (body.action === 'LOGOUT') {
        setData(null);
        setAuthenticated(false);
        setBusy(false);
        return;
      }
      setAuthenticated(true);
      if (result.data.saved) {
        setNotice(body.action === 'APPROVE' && body.type === 'applications'
          ? 'Kitchen approved. The partner can sign in. New orders are paused.'
          : 'Decision saved.');
      }
      result = await request();
      if (!result.data) setData(null);
    }
    if (result.signedOut) {
      setAuthenticated(false);
      setData(null);
    }
    if (result.data) {
      setData(result.data);
      setAuthenticated(true);
    } else if (body || !result.signedOut) setError(result.error);
    setBusy(false);
  }

  useEffect(() => { update(); }, []);

  return (
    <div className="admin">
      <header><div className="wrap review-row">
        <a aria-label="Qavoo home" href="/"><img src="/assets/qavoo-wordmark.png" alt="Qavoo" /></a>
        <strong>Partner operations</strong>
        {authenticated && <button disabled={busy} onClick={() => update({ action: 'LOGOUT' })}>Sign out</button>}
      </div></header>
      <div className="wrap">
        {authenticated ? <>
          <div className="review-row"><h1>Kitchen reviews</h1>
            <button disabled={busy} onClick={() => update()}>{busy ? 'Updating…' : '↻ Refresh'}</button>
          </div>
          {notice && <p className="review-success" role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          {data && <Queue data={data} busy={busy} save={update}/>}
        </> : busy ? <p role="status">Checking access…</p> :
          <form method="post" className="review-login form-card" onSubmit={event => {
            event.preventDefault();
            update({ action: 'LOGIN', password: new FormData(event.currentTarget).get('password') });
          }}>
            <h1>Admin sign in</h1>
            <p>Review kitchen applications and location changes.</p>
            {error && <p role="alert">{error}</p>}
            <label>Admin password<input type="password" name="password" autoComplete="current-password" required /></label>
            <button className="primary" type="submit">Sign in</button>
          </form>}
      </div>
    </div>
  );
}
