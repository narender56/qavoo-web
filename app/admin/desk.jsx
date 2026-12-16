import { useEffect, useRef, useState } from 'react';
import './desk.css';

const formatter = new Intl.DateTimeFormat('en-IN', { dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Kolkata' });
const currency = new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR' });
export const date = stamp => Number.isFinite(Date.parse(stamp)) ? formatter.format(new Date(stamp)) + ' IST' : 'Unavailable';
export const money = paise => Number.isSafeInteger(paise) ? currency.format(paise / 100) : 'Unavailable';
export const text = value => String(value || '').replaceAll('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
export function Tag({ tone, children }) {
  return <span className="desk-tag" data-tone={tone}>{children}</span>;
}

// Selection uses the opaque record ID. Never reuse an open action form across
// records, on an access change or when the source version changes.
export function Split({ rows, target, label, renderItem, children, busy, empty }) {
  const [picked, pick] = useState(target);
  const [details, show] = useState(!!target);
  const list = useRef(null);
  const record = useRef(null);
  const selected = rows.find(row => row.id === picked);
  const active = selected || (picked === target && target ? null : rows[0]);
  function focus(ref) {
    requestAnimationFrame(() => { ref.current?.focus({ preventScroll:true }); ref.current?.scrollIntoView({ block:'nearest' }); });
  }
  return <div className="desk-columns" data-details={details && !!selected}>
    <section className="desk-directory" aria-label={label} tabIndex={-1} ref={list}>
      <h2>{label} <span aria-live="polite">{rows.length}</span></h2>
      {rows.map(row => <button key={row.id} disabled={busy} aria-pressed={active === row} onClick={() => {
        pick(row.id); show(true); focus(record);
      }}>{renderItem(row)}</button>)}
      {!rows.length && <p className="desk-empty" role="status">{empty || 'No matching records in this view.'}</p>}
    </section>
    {active ? <article ref={record} className="desk-detail" tabIndex={-1}>
      <button className="back-results" onClick={() => { show(false); focus(list); }}>← Back to results</button>
      <div key={active.id + '.' + active.version}>{children(active)}</div>
    </article> : target && <p role="status">This record is no longer available in this view.</p>}
  </div>;
}

export function Tabs({ choices, current, onChange, label, disabled }) {
  return <nav className="desk-tabs" aria-label={label}>
    {Object.entries(choices).map(([key, { label, rows }]) => <button key={key} aria-pressed={current === key}
      disabled={disabled} onClick={() => onChange(key)}>{label} <span>{rows.length}</span></button>)}
  </nav>;
}

// Preserve the keyboard position even when the editor unmounts during preview.
export function usePreviewButton(preview) {
  const button = useRef(null);
  const previous = useRef(preview);
  useEffect(() => {
    if (previous.current && !preview) button.current?.focus();
    previous.current = preview;
  }, [preview]);
  return button;
}

export function Confirm({ busy, blocked = false, onCancel, onSave, summary, children, danger = false, label = 'Confirm change' }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <section className="desk-confirm">
    <h3 ref={heading} tabIndex={-1}>{summary}</h3>
    {children}
    <div className="desk-actions">
      <button className={danger ? 'negative' : 'primary'} type="button" disabled={busy || blocked} onClick={onSave}>{busy ? 'Saving…' : label}</button>
      {onCancel && <button type="button" disabled={busy} onClick={onCancel}>Edit</button>}
    </div>
  </section>;
}
