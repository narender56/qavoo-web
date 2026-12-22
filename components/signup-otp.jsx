'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { workspaceFetch } from '../lib/workspace-status.mjs';

const clean = value => {
  const digits = value.trim().replace(/[\s().-]/g, '');
  return /^\+91\d{0,10}$/.test(digits) ? digits.slice(3) : digits;
};

/** Pressing Sign up sends the OTP. The request itself goes out once the OTP is right. */
export function useSignupOtp({ enabled, requestId, initialPhone, revision, resetKey }) {
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [challenge, setChallenge] = useState('');
  const [proof, setProof] = useState('');
  const [code, setCode] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [deadline, setDeadline] = useState(0);
  const [wait, setWait] = useState(0);
  const inFlight = useRef(false);

  // Whatever the server answers, its errors belong next to the details.
  useEffect(() => { setOpen(false); setCode(''); }, [revision]);
  useEffect(() => { setProof(''); setChallenge(''); }, [resetKey]);
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setWait(seconds);
      if (!seconds) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  function cooldown(seconds) {
    if (!(seconds > 0)) return;
    setWait(seconds);
    setDeadline(Date.now() + seconds * 1000);
  }

  async function call(action, extra) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(action);
    setError('');
    const result = await workspaceFetch('/partner/verify-phone', { action, requestId, phone: '+91' + phone, ...extra });
    inFlight.current = false;
    setBusy('');
    if (result.data) return result.data;
    setError(result.error || 'Something went wrong. Try again.');
    if (result.code === 'OTP_EXPIRED' || result.code === 'OTP_VERIFY_LIMIT') { setChallenge(''); setCode(''); }
    if (result.status === 429) cooldown(Number(result.retryAfter) || 30);
  }

  async function send() {
    const data = await call('SEND_CODE');
    if (!data) return;
    setChallenge(data.challengeToken);
    setCode('');
    cooldown(data.retryAfterSeconds);
    setOpen(true);
  }

  async function verify(form) {
    if (!challenge || !/^\d{6}$/.test(code)) {
      setError(challenge ? 'Enter the 6-digit OTP.' : 'Get a new OTP first.');
      return;
    }
    const data = await call('VERIFY_CODE', { challengeToken: challenge, code });
    if (!data) return;
    flushSync(() => setProof(data.phoneProof));
    form.requestSubmit();
  }

  return {
    phone, proof, code, open, busy, error, wait, setCode, send,
    changePhone(value) {
      const next = clean(value);
      if (!/^\d{0,10}$/.test(next)) return;
      setPhone(next);
      setError('');
      if (next !== phone) { setProof(''); setChallenge(''); }
    },
    back() { setOpen(false); setCode(''); setError(''); },
    onSubmit(event) {
      if (!enabled || proof) return;
      event.preventDefault();
      if (open) void verify(event.currentTarget);
      // An OTP sent a moment ago to this number still works.
      else if (challenge && wait > 0) { setError(''); setOpen(true); }
      else void send();
    },
  };
}

export function SignupPhone({ otp, disabled }) {
  return <label className="field kp-wide">
    Mobile number
    <span className="phone-field">
      <span aria-hidden="true">+91</span>
      <input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}"
        title="Enter a 10-digit mobile number" aria-label="Mobile number, 10 digits after +91" aria-describedby="signup-phone-hint"
        value={otp.phone} readOnly={disabled} onChange={event => otp.changePhone(event.target.value)} required />
    </span>
    <small id="signup-phone-hint" className="field-hint">You’ll get an OTP on this number.</small>
    <input type="hidden" name="phoneProof" value={otp.proof} />
  </label>;
}

export function SignupOtp({ otp, pending }) {
  const input = useRef(null);
  const locked = pending || !!otp.busy;
  useEffect(() => { if (otp.open) input.current?.focus(); }, [otp.open]);
  return <>
    <p className="kp-otp-intro">We sent a 6-digit OTP to <strong>+91 {otp.phone}</strong>.</p>
    <label className="field kp-otp">
      OTP
      <input ref={input} value={otp.code} type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
        readOnly={locked} aria-invalid={!!otp.error}
        onChange={event => otp.setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
    </label>
    {otp.error && <p className="form-errors" role="alert">{otp.error}</p>}
    <button className="button" type="submit" disabled={locked || otp.code.length !== 6}>
      {pending ? 'Signing up…' : otp.busy === 'VERIFY_CODE' ? 'Checking…' : 'Confirm'}
    </button>
    <div className="kp-otp-links">
      <button type="button" disabled={locked || otp.wait > 0} onClick={otp.send}>
        {otp.wait > 0 ? `Resend OTP in ${otp.wait}s` : 'Resend OTP'}</button>
      <button type="button" disabled={locked} onClick={otp.back}>Change number</button>
    </div>
  </>;
}
