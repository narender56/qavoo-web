import { NextResponse } from 'next/server';
import { workspaceRequest } from '../../../../lib/service-origin.mjs';
import { partnerApi } from '../../../../lib/partner-api.mjs';
import { applicationReference, changeFields, documentUploads } from '../../../../lib/kitchen-application.mjs';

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
  if (!workspaceRequest(request)) {
    return reply({ error: 'Open this page from the configured Qavoo website.' }, 403);
  }
  const length = Number(request.headers.get('content-length'));
  // Corrections can carry up to 1 MiB of documents, encoded as base64.
  if (!length || length > 1600000 || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return reply({ error: 'Invalid request.' }, 400);
  }
  const invalid = () => reply({ error: 'Check the details and try again.' }, 400);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== 'object') return invalid();
  const { action, version, id, phone, fields, challengeToken, code } = input;
  if (length > 12288 && action !== 'CORRECT' && action !== 'REAPPLY') return invalid();
  if (action === 'STATUS') {
    // A reference alone shows only the kitchen name and stage, as in Partner.
    if (typeof id !== 'string' || !applicationReference.test(id.trim())) return invalid();
    const result = await partnerApi('/partner/application-status', { reference: id.trim().toLowerCase() });
    if (result.status === 404) return reply({ error: 'No application was found for that reference. Check the reference and try again.' }, 404);
    if (result.status === 400) return invalid();
    const status = result.data;
    if (result.error || typeof status?.stage !== 'string' || typeof status.kitchen !== 'string') {
      return reply({ error: result.error || 'Could not check this reference. Try again shortly.' }, result.status || 502);
    }
    // Older services omit the flag, so they keep the previous code sign-in.
    return reply({ status: { kitchen: status.kitchen, stage: status.stage, tracked: status.tracked !== false } });
  }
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
        const documents = documentUploads(input.documents);
        if (!documents || (fields !== undefined && (!fields || typeof fields !== 'object'))) return invalid();
        const changes = fields ? pick(fields, changeFields) : {};
        if (!Object.keys(changes).length && !documents.length) return invalid();
        if (Object.keys(changes).length) body.fields = changes;
        if (documents.length) body.documents = documents;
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
