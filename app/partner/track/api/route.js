import { NextResponse } from 'next/server';
import { localOrigin, partnerApi } from '../../../../lib/partner-api.mjs';
import { changeFields } from '../../../../lib/kitchen-application.mjs';

const cookie = 'qavoo_case';
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const pick = (obj, keys) => Object.fromEntries(keys.filter(key => Object.hasOwn(obj, key)).map(key => [key, obj[key]]));

function reply(data, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function grant(request, response, value = '') {
  response.cookies.set(cookie, value, {
    httpOnly: true, sameSite: 'strict', secure: request.nextUrl.protocol === 'https:',
    maxAge: value ? 900 : 0, path: '/partner/track/api',
  });
  return response;
}

function publicCase(record) {
  return {
    ...pick(record, ['id','stage','version','createdAt','updatedAt','reasonCode','message','remedy','canCorrect','canReapply','canAppeal']),
    fields: pick(record.fields, changeFields),
    history: record.history.map(event => pick(event, ['at','stage','message'])),
  };
}

export async function POST(request) {
  const host = request.headers.get('host');
  if (!host || localOrigin(request.headers.get('origin')) !== request.nextUrl.protocol + '//' + host ||
      (request.headers.has('x-forwarded-host') && request.headers.get('x-forwarded-host') !== host)) {
    return reply({ error: 'Local access only.' }, 403);
  }
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 12288 || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return reply({ error: 'Invalid request.' }, 400);
  }
  const invalid = () => reply({ error: 'Check the details and try again.' }, 400);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== 'object') return invalid();
  const { action, version, id, phone, fields, challengeToken, code } = input;
  const [caseId, token] = (request.cookies.get(cookie)?.value || '').split('.');
  const body = { action };
  const authenticate = action === 'SEND_CODE' || action === 'VERIFY_CODE';
  if (action === 'SEND_CODE') {
    if (!validId(id) || typeof phone !== 'string' || !/^\+91[6-9]\d{9}$/.test(phone)) return invalid();
    Object.assign(body, { id, phone });
  } else if (action === 'VERIFY_CODE') {
    if (typeof challengeToken !== 'string' || typeof code !== 'string' || !/^\d{6}$/.test(code)) return invalid();
    Object.assign(body, { challengeToken, code });
  } else {
    if (!validId(caseId) || !/^[a-f0-9]{64}$/.test(token || '') || id !== caseId) {
      return reply({ error: 'Verify your number again to access this application.' }, 401);
    }
    if (!['VIEW', 'LOGOUT', 'CORRECT', 'REAPPLY', 'APPEAL'].includes(action)) return invalid();
    if (!['VIEW', 'LOGOUT'].includes(action)) {
      if (!Number.isSafeInteger(version) || version < 0) return invalid();
      body.version = version;
      if (action === 'APPEAL') {
        if (typeof input.reason !== 'string' || input.reason.trim().length < 10 || input.reason.length > 300) return invalid();
        body.reason = input.reason.trim();
      } else {
        if (!fields || typeof fields !== 'object') return invalid();
        body.fields = pick(fields, changeFields);
        if (!Object.keys(body.fields).length) return invalid();
      }
    }
  }

  const { data, error, status } = await partnerApi('/partner/applicant', body, authenticate ? undefined : token);
  if (action === 'LOGOUT') return grant(request, reply({ closed: true }));
  if (error) {
    const result = reply({ error }, status || 502);
    return !authenticate && (status === 401 || status === 403) ? grant(request, result) : result;
  }
  if (action === 'SEND_CODE' && typeof data.challengeToken === 'string') return reply({ challengeToken: data.challengeToken });
  if (!validId(data.case?.id) || !data.case.fields || !Array.isArray(data.case.history) ||
      (!authenticate && data.case.id !== caseId)) return reply({ error: 'Application unavailable.' }, 502);
  const response = reply({ case: publicCase(data.case) });
  if (action !== 'VERIFY_CODE') return response;
  if (!/^[a-f0-9]{64}$/.test(data.token)) return invalid();
  return grant(request, response, data.case.id + '.' + data.token);
}
