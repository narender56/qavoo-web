import { NextResponse } from 'next/server';
import { localOrigin, partnerApi } from '../../../lib/partner-api.mjs';

const cookie = 'qavoo_admin';
function reply(data, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function fail(error, status) {
  return reply({ error }, status);
}

function allowed(request) {
  const host = request.headers.get('host');
  const protocol = request.nextUrl.protocol;
  const origin = localOrigin(protocol + '//' + host);
  return origin && (request.method === 'GET' || request.headers.get('origin') === origin)
    && (!request.headers.has('x-forwarded-host') || request.headers.get('x-forwarded-host') === host);
}

function session(request) {
  const value = request.cookies.get(cookie)?.value;
  return /^[a-f0-9]{64}$/.test(value || '') ? value : undefined;
}

function setSession(response, token = '', secure = false) {
  response.cookies.set(cookie, token, {
    httpOnly: true, sameSite: 'strict', path: '/admin', maxAge: token ? 3600 : 0,
    secure,
  });
  return response;
}

function unauthorized() {
  return setSession(fail('Sign in to continue.', 401));
}

const reads = new Map([
  ['session', 'session'], ['reviews', 'partners'], ['staff', 'staff'], ['audit', 'audit'],
]);

export async function GET(request) {
  if (!allowed(request)) return fail('Local access only.', 403);
  const token = session(request);
  if (!token) return unauthorized();
  const path = reads.get(request.nextUrl.searchParams.get('view') ?? 'reviews');
  if (!path) return fail('Unknown section.', 400);
  const { data, error, status } = await partnerApi('/admin/' + path, undefined, token);
  if (status === 401) return unauthorized();
  if (error) return fail(error, status || 502);
  return reply(data);
}

// Keep the one-time owner bootstrap and provider credentials outside Next.
const publicActions = new Map([
  ['LOGIN', ['login', 'email', 'password']],
  ['MFA', ['mfa', 'challengeToken', 'code']],
  ['START', ['activate/start', 'inviteToken', 'password']],
  ['FINISH', ['activate/finish', 'confirmationToken', 'code']],
]);

function fields(input, names) {
  return Object.fromEntries(names.map(name => [name, input[name]]));
}

async function authenticate(request, input, route) {
  const [path, ...names] = route;
  const { data, error, status } = await partnerApi('/admin/auth/' + path, fields(input, names));
  if (error) return fail(error, status || 502);
  if (input.action === 'LOGIN') return reply({ challengeToken: data.challengeToken });
  if (input.action === 'START') return reply({ confirmationToken: data.confirmationToken, secret: data.secret });
  if (!/^[a-f0-9]{64}$/.test(data.token)) return fail('Sign-in did not finish. Please retry.', 502);
  return setSession(reply({ signedIn: true }), data.token, request.nextUrl.protocol === 'https:');
}

const staffActions = new Set(['SET_ACCESS', 'DISABLE', 'ENABLE', 'REVOKE_SESSIONS', 'REISSUE_INVITE']);
const validId = id => typeof id === 'string' && /^[\w-]{1,100}$/.test(id);

async function change(path, body, token, review = false) {
  const { data, error, status } = await partnerApi('/admin/' + path, body, token);
  if (status === 401) return unauthorized();
  if (error) return fail(error, status || 502);
  return reply(review ? { saved: true } : data);
}

const endpoints = new Map([
  ['applications', ['APPROVE', 'REJECT']],
  ['location-requests', ['APPROVE', 'REJECT']],
  ['kitchens', ['SUSPEND', 'REINSTATE']],
]);

export async function POST(request) {
  if (!allowed(request)) return fail('Local access only.', 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return fail('Expected JSON.', 415);
  }
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 8192) return fail('Invalid request size.', 413);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== 'object') return fail('Invalid request.', 400);
  const { type, id, action, latitude, longitude } = input;
  if (publicActions.has(action)) return authenticate(request, input, publicActions.get(action));
  const token = session(request);
  if (action === 'LOGOUT') {
    if (token) await partnerApi('/admin/auth/logout', {}, token);
    return setSession(reply({ signedIn: false }));
  }
  if (!token) return unauthorized();
  if (action === 'DEPARTMENT') return change('departments', { name: input.name }, token);
  if (action === 'INVITE') return change('staff/invite', fields(input, ['name','email','departmentId','grants']), token);
  if (action === 'ROLE' && (id === undefined || validId(id))) {
    return change(id ? 'roles/' + id : 'roles', fields(input, ['name','permissions']), token);
  }
  if (staffActions.has(action) && validId(id)) {
    return change('staff/' + id, fields(input, ['action','departmentId','grants']), token);
  }
  if (!endpoints.get(type)?.includes(action) || !validId(id)) return fail('Invalid review action.', 400);
  const body = { action };
  if (action === 'APPROVE') {
    if (input.verified !== true) return fail('Verify the details first.', 400);
    body.verified = true;
    if (type === 'applications') {
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        return fail('Check the latitude and longitude.', 400);
      }
      Object.assign(body, { latitude, longitude });
    }
  }
  if (action === 'REJECT' || action === 'SUSPEND') {
    body.reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (body.reason.length < 10 || body.reason.length > 300) return fail('Give a reason in 10–300 characters.', 400);
  }
  return change(type + '/' + id, body, token, true);
}
