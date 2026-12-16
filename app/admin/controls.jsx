import { useState } from 'react';
import './controls.css';

const decisions = {
  VERIFY_PAYOUT: ['Verify payout method', 'Mark the masked destination verified. This does not transfer money or open the kitchen.'],
  REJECT_PAYOUT: ['Reject payout method', 'The partner will see the reason and must resubmit the payout setup.'],
  BAN: ['Ban kitchen', 'End Partner access and stop new orders indefinitely. Outstanding paid orders must be resolved first. Payouts stay separate.'],
  UNBAN: ['Lift ban', 'Lift the ban only. Existing suspensions and payout holds remain. Orders stay paused.'],
  HOLD: ['Hold payouts', 'Block further payouts. Access, orders and recorded earnings stay unchanged.'],
  RELEASE: ['Release hold', 'Allow eligible payouts again. No money moves now.'],
  APPROVE_PHOTO: ['Approve photo', 'Publish this menu photo in place of any previous photo.'],
  REJECT_PHOTO: ['Reject photo', 'Remove the submission from review. Keep any published photo.'],
};
const payoutLabels = { NOT_SUBMITTED: 'Not submitted', PENDING: 'Pending verification', VERIFIED: 'Verified', REJECTED: 'Rejected' };
const status = row => row.banned ? 'Banned' : row.suspended ? 'Suspended' : row.active ? 'Activated' : row.ready ? 'Ready to activate' : 'Setup required';
const filters = {
  'All kitchens': () => true,
  'Setup required': row => row.required,
  'Payout checks': row => row.payoutStatus === 'PENDING',
  'Pending photos': row => row.photos.length > 0,
  'Payout holds': row => row.payoutHold,
  'Restricted access': row => row.banned || row.suspended,
};

function Decision({ row, actions, busy, save, photo }) {
  const [action, choose] = useState('');
  if (!action) return <div className="review-buttons">
    {actions.map(key => <button key={key} disabled={busy} className={/^(BAN|HOLD|REJECT)/.test(key) ? 'negative' : ''}
      onClick={() => choose(key)}>{decisions[key][0]}</button>)}
  </div>;
  async function submit(event) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason').trim();
    if (await save({ action, type:'controls', kitchenId:row.kitchenId, version:row.version, reason, photoId:photo?.id })) choose('');
  }
  return <form className="review-decision" onSubmit={submit}>
    <h3>{decisions[action][0]} · {photo?.mealName || row.name}</h3>
    <p>{decisions[action][1]}</p>
    <label>Reason (10–300 characters)
      <textarea name="reason" required rows={3} minLength={10} maxLength={300} placeholder="Leave out private account and bank details."/>
    </label>
    <div className="review-buttons">
      <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Confirm decision'}</button>
      <button type="button" disabled={busy} onClick={() => choose('')}>Cancel</button>
    </div>
  </form>;
}

function Setup({ row, save, busy }) {
  return <article className="review-inspector kitchen-setup">
    <div className="review-row"><h2>{row.name}</h2><span className="review-badge" data-status={row.active ? 'APPROVED' : 'PENDING'}>{status(row)}</span></div>
    <p className="review-id">{row.kitchenId}</p>
    {row.required && <p className="setup-hint">{row.ready ? 'Ready for activation in Partner. The kitchen must then open for orders.' : 'The partner must complete setup and activate before opening for orders.'}</p>}
    <dl>
      <div><dt>Plan</dt><dd>{row.plan === 'LAUNCH' ? 'Launch' : 'Not recorded'}</dd></div>
      <div><dt>Terms</dt><dd>{row.termsVersion || 'Not recorded'}</dd></div>
      <div><dt>Hours</dt><dd>{row.openingHours || 'Not set'}</dd></div>
      <div><dt>Preparation</dt><dd>{row.etaMin ? row.etaMin + '–' + row.etaMax + ' min' : 'Not set'}</dd></div>
      <div><dt>Service</dt><dd>{row.deliveryEnabled ? 'Pickup and kitchen delivery' : 'Pickup'}</dd></div>
      <div><dt>Menu</dt><dd>{row.menuReady ? 'At least one available dish' : 'No eligible dish available'}</dd></div>
    </dl>
    <section>
      <h3>Payout verification</h3>
      <p>{payoutLabels[row.payoutStatus]}{row.payoutMethod && (({DEMO_BANK:' · Demo bank',DEMO_UPI:' · Demo UPI',BANK:' · Bank',UPI:' · UPI'})[row.payoutMethod])}</p>
      {row.payoutReason && <p>{row.payoutReason}</p>}
      {row.canVerify && row.payoutStatus === 'PENDING' &&
        <Decision {...{ row, save, busy }} actions={['VERIFY_PAYOUT','REJECT_PAYOUT']}/>}
    </section>
    {row.canReview && <section>
      <h3>Pending menu photos · {row.photos.length}</h3>
      {row.photos.map(photo => <div key={photo.id} className="setup-photo">
        <img src={'data:image/jpeg;base64,' + photo.jpeg} alt={photo.mealName + ' pending photo'} loading="lazy"/>
        <strong>{photo.mealName}</strong>
        <p>Submitted {new Date(photo.submittedAt).toLocaleString('en-IN', { timeZone:'Asia/Kolkata' })} IST</p>
        <Decision {...{ row, save, busy, photo }} actions={['APPROVE_PHOTO', 'REJECT_PHOTO']}/>
      </div>)}
    </section>}
    <section>
      <h3>Access</h3>
      <p>{row.suspended ? 'Suspended' : 'No suspension'} · {row.banned ? 'Banned' : 'No ban'}</p>
      <p>Manage temporary suspensions under Kitchen reviews.</p>
      {row.canModerate && <Decision {...{ row, save, busy }} actions={[row.banned ? 'UNBAN' : 'BAN']}/>}
    </section>
    <section>
      <h3>Settlement controls</h3>
      <p>{row.payoutHold ? 'Payouts on hold' : 'No payout hold'}</p>
      {row.canModerate && <Decision {...{ row, save, busy }} actions={[row.payoutHold ? 'RELEASE' : 'HOLD']}/>}
    </section>
  </article>;
}

export function Controls({ data, busy, save }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All kitchens');
  const [selection, select] = useState('');
  const rows = data.kitchens.filter(filters[filter]).filter(row =>
    [row.name, row.kitchenId].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const active = rows.find(row => row.kitchenId === selection) || rows[0];
  return <div className="review-workspace" data-detail={!!selection && !!active}>
    <section className="review-list" aria-label="Kitchen setup queue">
      <div className="review-filters">
        <input type="search" aria-label="Find a kitchen" placeholder="Kitchen name or ID" value={search}
          onChange={event => { setSearch(event.target.value); select(''); }}/>
        <select aria-label="Setup filter" value={filter} onChange={event => { setFilter(event.target.value); select(''); }}>
          {Object.keys(filters).filter(key => key !== 'Pending photos' || data.kitchens.some(row => row.canReview))
            .map(key => <option key={key}>{key}</option>)}
        </select>
      </div>
      <div className="review-scroll">
        {rows.map(row => <button key={row.kitchenId} disabled={busy} aria-pressed={row === active}
          onClick={() => select(row.kitchenId)}>
          <strong>{row.name}</strong>
          <span>{status(row)} · {payoutLabels[row.payoutStatus]}</span>
          {row.payoutHold && <span>Payouts on hold</span>}
          {!!row.photos.length && <span>Pending photos · {row.photos.length}</span>}
        </button>)}
      </div>
    </section>
    {!!selection && <button className="back-results" onClick={() => select('')}>← Back to results</button>}
    {active ? <Setup key={active.kitchenId + ':' + active.version} row={active} {...{ save, busy }}/>
      : <p className="review-empty">No kitchens match this view.</p>}
  </div>;
}
