import { useState } from 'react';
import { CaseReview } from './case-review';
import { applicationStages, businessTypes, taxStatuses } from '../../lib/kitchen-application.mjs';
import { googleMapLink } from '../../lib/map-link.mjs';

const sections = {
  applications: { label: 'Applications', statuses: ['PENDING', ...Object.keys(applicationStages)] },
  requests: { label: 'Location changes', statuses: ['PENDING', 'APPROVED', 'REJECTED'] },
  kitchens: { label: 'Kitchens', statuses: ['APPROVED', 'SUSPENDED'] },
};
const confirmations = { APPROVE: 'Confirm approval', REJECT: 'Confirm rejection', SUSPEND: 'Confirm suspension', REINSTATE: 'Lift suspension' };
const decisions = { APPROVE: 'Approve', REJECT: 'Reject', SUSPEND: 'Suspend', REINSTATE: 'Lift suspension' };
const formatDate = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});

function MapLink({ query, children = 'View map' }) {
  return <a target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)}>{children} ↗</a>;
}

function badgeStatus(row) {
  if (row.banned) return 'BANNED';
  if (row.status === 'APPROVED' && row.onboardingStatus === 'SETUP') return 'Setup required';
  return row.stage || row.status;
}

function Badge({ status }) {
  return <span className="review-badge" data-status={status}>{applicationStages[status] || status.toLowerCase()}</span>;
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
  const [verified, verify] = useState(false);
  const kitchen = section === 'kitchens';
  const approving = action === 'APPROVE';
  const needsReason = action === 'REJECT' || action === 'SUSPEND';
  const choices = kitchen ? [row.status === 'APPROVED' ? 'SUSPEND' : 'REINSTATE'] : ['APPROVE', 'REJECT'];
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
    });
  }

  return (
    <form className="review-decision" onSubmit={submit}>
      <h3>{decisions[action]} {kitchen ? 'kitchen access' : 'location change'}?</h3>
      {kitchen && <p>{action === 'SUSPEND' ? 'The partner will lose access and the kitchen will stop receiving new orders.' : row.banned
        ? 'This lifts the temporary suspension only. The ban stays in effect and the partner cannot sign in.'
        : 'The partner can sign in. Setup requirements and payout holds remain. Orders stay paused until the partner opens the kitchen.'}</p>}
      {needsReason && (
        <label>Reason (10–300 characters)
          <textarea name="reason" required minLength={10} maxLength={300} rows={3} />
        </label>
      )}
      {approving && (
        <label className="check">
          <input type="checkbox" required checked={verified} onChange={event => verify(event.target.checked)} />
          I verified the new address and map pin. This will replace the current location.
        </label>
      )}
      <div className="review-buttons">
        <button className={needsReason ? 'negative' : 'primary'} type="submit"
          disabled={busy || (approving && !verified)}>
          {busy ? 'Saving…' : confirmations[action]}
        </button>
        <button type="button" disabled={busy} onClick={() => { choose(''); verify(false); }}>Cancel</button>
      </div>
    </form>
  );
}

function Inspector({ row, section, busy, save, verificationDocuments }) {
  const application = section === 'applications';
  const location = section === 'requests';
  const kitchen = section === 'kitchens';
  return (
    <article className="review-inspector">
      <div className="review-row"><h2>{row.title}</h2><Badge status={badgeStatus(row)} /></div>
      <p className="review-id">{row.id || row.kitchenId}</p>
      <dl>
        {row.createdAt && <Details label="Submitted">{formatDate.format(new Date(row.createdAt))} IST{row.source && ' · ' + row.source}</Details>}
        {application && <>
          <Details label="Applicant">{row.name}<br/>{row.email}</Details>
          <Details label="Business type">{businessTypes[row.businessType] || 'Not supplied'}</Details>
          <Details label="GST registration">{taxStatuses[row.taxStatus] || 'Not supplied'}</Details>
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
        {kitchen && <>
          <Details label="Setup">{row.onboardingStatus === 'SETUP' ? 'Setup required · Orders paused'
            : row.onboardingStatus === 'ACTIVE' ? 'Activated · Opening is separate' : 'No setup record'}</Details>
          <Details label="Access">{row.status === 'SUSPENDED' ? 'Suspended' : 'No suspension'} · {row.banned ? 'Banned' : 'No ban'}</Details>
          <Details label="Delivery radius">{row.deliveryRadiusKm} km</Details>
        </>}
        {location && <Details label="Request reason">{row.reason}</Details>}
        {row.decisionReason && <Details label="Review note">{row.decisionReason}</Details>}
      </dl>
      {application ? <CaseReview {...{row,busy,save,formatDate,verificationDocuments}}/> : row.canReview && <Decision row={row} section={section} busy={busy} save={save}/>}
    </article>
  );
}

function pending(row) {
  return row.stage ? !['APPROVED', 'REJECTED'].includes(row.stage) : row.status === 'PENDING';
}

export function Queue({ data, busy, save, permissions, target }) {
  const available = Object.entries(sections).filter(([id]) =>
    permissions.includes((id === 'requests' ? 'locations' : id) + '.read'));
  if (available[0][0] === 'requests' && available.length === 2) available.reverse();
  // The target may have left this employee's scope between the two requests.
  const linked = target && available.some(([id]) => id === target.section);
  const [detail, openDetail] = useState(!!linked);
  const [section, setSection] = useState(linked ? target.section : available[0][0]);
  const [status, setStatus] = useState(linked || section === 'kitchens' ? '' : 'PENDING');
  const [search, setSearch] = useState('');
  const [selection, select] = useState(linked ? target.id : '');
  const kitchens = new Map(data.kitchens.map(row => [row.kitchenId, row]));
  const rows = data[section]
    .filter(row => !status || (status === 'PENDING' ? pending(row) : (row.stage || row.status) === status))
    .map(row => {
      const current = kitchens.get(row.kitchenId);
      return { ...row, current, title: row.kitchen || current?.name || row.kitchenId, key: row.id || row.kitchenId };
    })
    .filter(row => [row.title, row.name, row.email, row.phone, row.current?.phone, row.key, row.locality, row.address]
      .join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => section === 'kitchens' ? a.title.localeCompare(b.title) : new Date(b.createdAt) - new Date(a.createdAt));
  const active = rows.find(row => row.key === selection) || (linked && selection === target.id ? null : rows[0]);

  return <>
    <nav className="review-sections" aria-label="Review queues">
      {available.map(([key, { label }]) => (
        <button key={key} aria-pressed={section === key} disabled={busy} onClick={() => {
          openDetail(false); setSection(key); setStatus(key === 'kitchens' ? '' : 'PENDING'); setSearch(''); select('');
        }}>
          {label}<span>{key === 'kitchens' ? data.kitchens.length : data[key].filter(pending).length}</span>
        </button>
      ))}
    </nav>
    <div className="review-workspace" data-detail={detail}>
      <section className="review-list" aria-label={sections[section].label}>
        <div className="review-filters">
          <input type="search" aria-label="Search records" placeholder="Name, phone or ID" value={search}
            disabled={busy} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Filter by status" disabled={busy} value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {sections[section].statuses.map(value => <option value={value} key={value}>{applicationStages[value] || value[0] + value.slice(1).toLowerCase()}</option>)}
          </select>
        </div>
        <div className="review-scroll">
          {rows.map(row => (
            <button key={row.key} disabled={busy} onClick={() => { select(row.key); openDetail(true); }} aria-pressed={row === active}>
              <span className="review-row"><strong>{row.title}</strong><Badge status={badgeStatus(row)}/></span>
              <span>{row.locality || row.address}</span>
              <small>{row.createdAt ? formatDate.format(new Date(row.createdAt)) + ' IST' : row.phone || row.kitchenId}</small>
            </button>
          ))}
        </div>
      </section>
      {detail && <button className="back-results" onClick={() => openDetail(false)}>← Back to results</button>}
      {active ? <Inspector key={section + active.key + active.status + (active.version ?? '')} row={active} section={section} busy={busy} save={save}
        verificationDocuments={data.verificationDocuments}/>
        : <div className="review-empty"><h2>{search ? 'No matching records' : 'No ' + (status ? status.toLowerCase() + ' ' : '') + sections[section].label.toLowerCase()}</h2>
          <p>{search || status ? 'Try another search or status.' : 'Refresh to check for updates.'}</p></div>}
    </div>
  </>;
}
