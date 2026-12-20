'use client';

import { useEffect, useRef, useState } from 'react';
import { workspaceFetch } from '../lib/workspace-status.mjs';

export function PartnerPhoneVerification({ requestId, value, disabled, onVerified }) {
  const [phone, setPhone] = useState(value ?? '');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [proof, setProof] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [deadline, setDeadline] = useState(0);
  const [wait, setWait] = useState(0);
  const mobile = useRef(null);
  const codeInput = useRef(null);
  const inFlight = useRef(false);
  const validPhone = /^[6-9]\d{9}$/.test(phone);

  useEffect(() => {
    if (!deadline) return;
    const remaining = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const timer = setInterval(() => {
      const seconds = remaining();
      setWait(seconds);
      if (!seconds) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  useEffect(() => {
    if (challenge && !proof) codeInput.current?.focus();
  }, [challenge, proof]);

  function cooldown(seconds) {
    if (!seconds || seconds < 0) return;
    setWait(seconds);
    setDeadline(Date.now() + seconds * 1000);
  }

  function changeNumber() {
    setChallenge('');
    setCode('');
    setProof(null);
    setError('');
    onVerified(null, true);
    requestAnimationFrame(() => mobile.current?.focus());
  }

  function editNumber(value) {
    const digits = value.trim().replace(/[\s().-]/g, '');
    const national = /^\+91[6-9]\d{9}$/.test(digits) ? digits.slice(3) : digits;
    if (!/^\d{0,10}$/.test(national)) {
      setError('Enter the 10-digit mobile number, or paste it with +91.');
      return;
    }
    if (national !== phone) {
      setPhone(national);
      onVerified(null);
    }
    setError('');
  }

  async function check(action) {
    const sending = action === 'SEND_CODE';
    if (inFlight.current || disabled || !validPhone ||
        (sending ? wait > 0 : !challenge || !/^\d{6}$/.test(code))) return;
    inFlight.current = true;
    setBusy(action);
    setError('');
    const result = await workspaceFetch('/partner/verify-phone', {
      action, requestId, phone: '+91' + phone,
      ...(!sending && { challengeToken: challenge, code }),
    });
    inFlight.current = false;
    setBusy('');
    if (!result.data) {
      setError(result.error || 'Couldn’t verify the number. Try again.');
      if (result.code === 'OTP_EXPIRED' || result.code === 'OTP_VERIFY_LIMIT') setChallenge('');
      if (result.status === 429) cooldown(Number(result.retryAfter) || 30);
      return;
    }
    if (sending) {
      setProof(null);
      onVerified(null);
      setChallenge(result.data.challengeToken);
      setCode('');
      cooldown(result.data.retryAfterSeconds);
    } else {
      setCode('');
      setProof(result.data.phoneProof);
      onVerified(result.data.phoneProof);
    }
  }

  return <>
    <label className="field">
      Mobile number
      <span className="phone-field">
        <span aria-hidden="true">+91</span>
        <input ref={mobile} name="phone" type="tel" inputMode="numeric" autoComplete="tel-national"
          aria-label="Mobile number, 10 digits after +91" pattern="[6-9][0-9]{9}"
          value={phone} readOnly={disabled || !!busy || !!challenge || !!proof}
          onChange={event => editNumber(event.target.value)} required />
      </span>
    </label>
    <div className="signup-phone-verification">
      {proof ? <>
        <input type="hidden" name="phoneProof" value={proof} />
        <p role="status">Number verified · •••• {phone.slice(-4)}</p>
        <button type="button" className="button button-outline" disabled={disabled} onClick={changeNumber}>Change number</button>
      </> : <>
        {challenge && <label className="field">
          Verification code
          <input ref={codeInput} value={code} type="text" inputMode="numeric" autoComplete="one-time-code"
            maxLength={6} disabled={disabled || !!busy}
            onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              void check('VERIFY_CODE');
            }} />
        </label>}
        {challenge && <p className="form-note">Enter the six-digit code for •••• {phone.slice(-4)}.</p>}
        <div className="partner-links">
          {challenge && <button type="button" className="button" disabled={disabled || !!busy || code.length !== 6}
            onClick={() => check('VERIFY_CODE')}>{busy === 'VERIFY_CODE' ? 'Verifying…' : 'Verify code'}</button>}
          <button type="button" className="button button-outline" disabled={disabled || !!busy || !validPhone || wait > 0}
            onClick={() => check('SEND_CODE')}>{busy === 'SEND_CODE' ? 'Requesting…'
              : wait > 0 ? `Resend in ${wait}s` : challenge ? 'Resend code' : 'Send verification code'}</button>
          {challenge && <button type="button" className="button button-outline" disabled={disabled || !!busy} onClick={changeNumber}>Change number</button>}
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </>;
}
