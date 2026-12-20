import { NextResponse } from 'next/server';
import { partnerApi } from '../../../lib/partner-api.mjs';
import { workspaceRequest } from '../../../lib/service-origin.mjs';
import { submissionIdPattern } from '../../../lib/submissions.mjs';

const token = /^[a-f0-9]{64}$/i;
const messages = {
  OTP_INVALID: 'That code didn’t match. Check it and try again.',
  OTP_EXPIRED: 'That code has expired. Send a new one.',
  OTP_COOLDOWN: 'Wait before sending another code.',
  OTP_SEND_LIMIT: 'Too many codes requested. Try again later.',
  OTP_VERIFY_LIMIT: 'Too many incorrect attempts. Try again later.',
  OTP_UNAVAILABLE: 'Verification is temporarily unavailable. Try again shortly.',
  REGISTRATION_PAUSED: 'New applications are paused.',
};

function reply(body, status = 200, retryAfter) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (retryAfter) headers['Retry-After'] = retryAfter;
  return NextResponse.json(body, { status, headers });
}

export async function POST(request) {
  if (!workspaceRequest(request)) return reply({ error: 'Open signup from the Qavoo website.' }, 403);
  const length = Number(request.headers.get('content-length'));
  const invalid = () => reply({ error: 'Check the mobile number and code.' }, 400);
  if (!length || length > 1024 || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return invalid();
  }
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== 'object') return invalid();
  const { action, requestId, phone, challengeToken, code } = input;
  if (!['SEND_CODE', 'VERIFY_CODE'].includes(action) ||
      typeof requestId !== 'string' || !submissionIdPattern.test(requestId) ||
      typeof phone !== 'string' || !/^\+91[6-9]\d{9}$/.test(phone) ||
      (action === 'VERIFY_CODE' && (typeof challengeToken !== 'string' || !token.test(challengeToken) ||
        typeof code !== 'string' || !/^\d{6}$/.test(code)))) return invalid();

  const result = await partnerApi('/partner/onboarding-verification', {
    action, requestId, phone, source: 'web',
    ...(action === 'VERIFY_CODE' && { challengeToken, code }),
  });
  if (result.error) {
    return reply({
      code: result.code,
      error: messages[result.code] || 'Verification is temporarily unavailable. Try again shortly.',
    }, result.status || 502, result.retryAfter);
  }
  const { data } = result;
  if (action === 'SEND_CODE' && token.test(data?.challengeToken || '') && Number.isSafeInteger(data.retryAfterSeconds)) {
    return reply({ challengeToken: data.challengeToken, retryAfterSeconds: data.retryAfterSeconds });
  }
  if (action === 'VERIFY_CODE' && token.test(data?.phoneProof || '') && Number.isFinite(Date.parse(data.expiresAt))) {
    return reply({ phoneProof: data.phoneProof, expiresAt: data.expiresAt });
  }
  return reply({ error: 'Verification is temporarily unavailable. Try again shortly.' }, 502);
}
