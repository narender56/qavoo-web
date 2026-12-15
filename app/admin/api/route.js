import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { localOrigin, partnerApi } from '../../../lib/partner-api.mjs';

const cookie = 'qavoo_admin';
const lifetime = 60 * 60;
const digest = value => createHash('sha256').update(value).digest();
// Single local Next process. Restarts intentionally invalidate every session.
const sessions = new Map();
const failures = [];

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

function credentialsReady() {
  const { QAVOO_ADMIN_TOKEN: token, QAVOO_ADMIN_PASSWORD: password, QAVOO_API_URL: url } = process.env;
  return /^[a-zA-Z0-9_-]{32,256}$/.test(token) && password?.trim().length >= 16 && token !== password && localOrigin(url);
}

function sessionId(request) {
  return digest(request.cookies.get(cookie)?.value || '').toString('hex');
}

function signedIn(request) {
  return credentialsReady() && sessions.get(sessionId(request)) > Date.now();
}

function sessionResponse(request, login) {
  const response = reply({ signedIn: login });
  const value = login ? randomBytes(32).toString('hex') : '';
  sessions.delete(sessionId(request));
  if (login) {
    for (const [id, expires] of sessions) if (expires <= Date.now()) sessions.delete(id);
    sessions.set(digest(value).toString('hex'), Date.now() + lifetime * 1000);
  }
  response.cookies.set(cookie, value, {
    httpOnly: true, sameSite: 'strict', path: '/admin', maxAge: login ? lifetime : 0,
    secure: request.nextUrl.protocol === 'https:',
  });
  return response;
}

function login(request, password) {
  if (!credentialsReady()) return fail('Local admin access is not configured.', 503);
  const now = Date.now();
  while (failures.length && failures[0] <= now - 60_000) failures.shift();
  if (failures.length >= 5) return fail('Too many attempts. Try again in one minute.', 429);
  if (typeof password !== 'string' || !timingSafeEqual(digest(password), digest(process.env.QAVOO_ADMIN_PASSWORD))) {
    failures.push(now);
    return fail('Incorrect admin password.', 401);
  }
  failures.length = 0;
  return sessionResponse(request, true);
}

function unauthorized() {
  return fail('Sign in to review kitchens.', 401);
}

export async function GET(request) {
  if (!allowed(request)) return fail('Local access only.', 403);
  if (!signedIn(request)) return unauthorized();
  const { data, error } = await partnerApi('/admin/partners');
  if (![data?.applications, data?.kitchens, data?.requests].every(Array.isArray)) {
    return fail(error || 'Could not load the review queue.', 502);
  }
  return reply({ applications: data.applications, kitchens: data.kitchens, requests: data.requests });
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
  if (action === 'LOGIN') return login(request, input.password);
  if (action === 'LOGOUT') return sessionResponse(request, false);
  if (!signedIn(request)) return unauthorized();
  if (!endpoints.get(type)?.includes(action) || typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) {
    return fail('Invalid review action.', 400);
  }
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
  const { error } = await partnerApi('/admin/' + type + '/' + id, body);
  return error ? fail(error, 502) : reply({ saved: true });
}
