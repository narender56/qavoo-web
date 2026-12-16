import { pricingBody, setupBody } from '../../../lib/commercial.mjs';
import { settlementBody } from '../../../lib/settlements.mjs';
import { orderBody } from '../../../lib/orders.mjs';
import { publishingBody } from '../../../lib/publishing.mjs';
import { adminFleetBody } from '../../../lib/fleet.mjs';
import { intakeBody } from '../../../lib/monitoring.mjs';
import { publishedSite, verificationChecklist } from '../../../lib/published-site.mjs';
import { financeBody } from '../../../lib/finance.mjs';
import { customerBody, supportBody } from '../../../lib/service-desk.mjs';
import { openSubmissions } from '../../../lib/submissions.mjs';
import { forwardContacts } from '../../../lib/support-outbox.mjs';
import { NextResponse } from 'next/server';
import { workspaceRequest, hostedWebsite } from '../../../lib/service-origin.mjs';
import { partnerApi } from '../../../lib/partner-api.mjs';

const cookie = 'qavoo_admin';
function reply(data, status = 200, retryAfter) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store',
    ...(retryAfter && {'Retry-After':retryAfter}) } });
}

function fail(error, status) {
  return reply({ error }, status);
}

function failure({error,status,retryAfter,code}) {
  return reply({error,code},status || 502,retryAfter);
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
  ['setup', 'commercial/work'], ['orders', 'orders'],
  ['fleet', 'fleet'],
  ['monitoring', 'operations/monitoring'],
  ['customers', 'customers'], ['closures', 'customers'], ['support', 'support'],
  ['controls', 'kitchen-controls'], ['operations', 'operations'], ['session', 'session'], ['reviews', 'partners'], ['staff', 'staff'], ['audit', 'audit'],
]);

export async function GET(request) {
  if (!workspaceRequest(request)) return fail('Open this page from the configured Qavoo website.', 403);
  const token = session(request);
  if (!token) return unauthorized();
  const view = request.nextUrl.searchParams.get('view') ?? 'reviews';
  if (view === 'publishing') return change('publishing', { action:'DESK' }, token);
  if (view === 'settlements') return change('settlements', { action:'DESK' }, token);
  if (view === 'pricing') return change('pricing', { action:'DESK' }, token);
  if (view === 'finance') return change('finance', { action:'REPORT', period:'MONTH' }, token);
  const path = reads.get(view);
  if (!path) return fail('Unknown section.', 400);
  const query = new URLSearchParams();
  if (view === 'fleet') {
    for (const key of ['zoneId','stage','status','before','limit']) {
      const value = request.nextUrl.searchParams.get(key);
      if (value) query.set(key,value);
    }
  }
  const result = await partnerApi('/admin/' + path + (query.size ? '?' + query : ''), undefined, token);
  if (result.status === 401) return unauthorized();
  if (result.error) return failure(result);
  const {data} = result;
  if (path === 'partners' && data.applications?.some(row => row.canVerify)) {
    data.verificationDocuments = verificationChecklist((await publishedSite()).verificationDocuments);
  }
  if (!hostedWebsite() && path === 'support' && data.permissions?.canManage) {
    // Limit local outbox access to global staff. Kitchen-scoped reviewers
    // must not see the number of unverified web contacts.
    if (await canSync(token)) {
      let store;
      try {
        store = openSubmissions();
        data.queuedContacts = store.pendingCount();
      } catch {
        data.outboxUnavailable = true;
      } finally { store?.close(); }
    }
  }
  return reply(data);
}

async function canSync(token) {
  const { data } = await partnerApi('/admin/session', undefined, token);
  const global = permission => data?.grants?.some(grant =>
    grant.scope.type === 'GLOBAL' && grant.permissions.includes(permission));
  return global('support.manage') && global('support.read');
}

async function syncContacts(token) {
  if (hostedWebsite()) return fail('Contacts go directly to Support.', 409);
  if (!await canSync(token)) return fail('Global support access required.', 403);
  let store;
  try {
    store = openSubmissions();
    const remaining = await forwardContacts(store);
    return reply({ remaining });
  } catch {
    return fail('Could not access the local contact inbox.', 503);
  } finally { store?.close(); }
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
  const result = await partnerApi('/admin/auth/' + path, fields(input, names));
  if (result.error) return failure(result);
  const {data} = result;
  if (input.action === 'LOGIN') return reply({ challengeToken: data.challengeToken });
  if (input.action === 'START') return reply({ confirmationToken: data.confirmationToken, secret: data.secret });
  if (!/^[a-f0-9]{64}$/.test(data.token)) return fail('Sign-in did not finish. Please retry.', 502);
  return setSession(reply({ signedIn: true }), data.token, request.nextUrl.protocol === 'https:');
}

const staffActions = new Set(['SET_ACCESS', 'DISABLE', 'ENABLE', 'REVOKE_SESSIONS', 'REISSUE_INVITE']);
const validId = id => typeof id === 'string' && /^[\w-]{1,100}$/.test(id);

async function change(path, body, token, review = false) {
  const result = await partnerApi('/admin/' + path, body, token);
  if (result.status === 401) return unauthorized();
  if (result.error) return failure(result);
  return reply(review ? { saved: true } : result.data);
}

const endpoints = new Map([
  ['location-requests', ['APPROVE', 'REJECT']],
  ['kitchens', ['SUSPEND', 'REINSTATE']],
]);

const applicationActions = new Map([
  ['START_REVIEW', []], ['REQUEST_VERIFICATION', []], ['APPROVE', []],
  ['RECORD_VERIFICATION', ['latitude','longitude','checks','evidence']],
  ['REQUEST_INFORMATION', ['message','evidence']],
  ['REJECT', ['reasonCode','message','evidence','remedy']],
  ['RESOLVE_APPEAL', ['decision','message','evidence']],
]);
const controlActions = new Set(['VERIFY_PAYOUT','REJECT_PAYOUT','BAN','UNBAN','HOLD','RELEASE','APPROVE_PHOTO','REJECT_PHOTO']);
const validVersion = version => Number.isSafeInteger(version) && version >= 0;
const validText = text => typeof text === 'string' && text.trim().length >= 10 && text.length <= 300;

function applicationReview(input, token) {
  const { action, version, id, latitude, longitude } = input;
  if (!validVersion(version) || !validId(id) || !applicationActions.has(action)) return fail('Invalid review action.', 400);
  const names = applicationActions.get(action);
  const body = fields(input, ['version','action', ...names]);
  if (action === 'RECORD_VERIFICATION') {
    const required = ['phone', 'location', 'licensing', 'tax'];
    if (!required.every(key => body.checks?.[key] === true) ||
        !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return fail('Confirm all checks and enter a valid map pin.', 400);
    }
    const { documents } = body.checks;
    if (documents !== undefined && (!Array.isArray(documents) || documents.length > 8 ||
        documents.some(value => typeof value !== 'string' || !/^[\p{L}\p{N} ()_-]{2,48}$/u.test(value)))) {
      return fail('Check the verification documents.',400);
    }
    body.checks = { ...fields(body.checks, required), ...(documents !== undefined && { documents }) };
  }
  if (names.includes('message') && !validText(body.message)) return fail('Provide a message in 10–300 characters.', 400);
  if (names.includes('evidence') && !(action === 'REQUEST_INFORMATION' && !body.evidence) && !validText(body.evidence)) {
    return fail('Provide evidence in 10–300 characters.', 400);
  }
  return change('applications/' + id, body, token, true);
}

export async function POST(request) {
  if (!workspaceRequest(request)) return fail('Open this page from the configured Qavoo website.', 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return fail('Expected JSON.', 415);
  }
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 65536) return fail('Invalid request size.', 413);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== 'object') return fail('Invalid request.', 400);
  const { type, id, action } = input;
  if (type !== 'publishing' && length > 8192) return fail('Invalid request size.', 413);
  if (publicActions.has(action)) return authenticate(request, input, publicActions.get(action));
  const token = session(request);
  if (action === 'LOGOUT') {
    if (token) await partnerApi('/admin/auth/logout', {}, token);
    return setSession(reply({ signedIn: false }));
  }
  if (!token) return unauthorized();
  if (type === 'intake') {
    const body = intakeBody(input);
    return body ? change('operations/intake',body,token) : fail('Check the intake action, version and reason.',400);
  }
  if (type === 'fleet') {
    const body = adminFleetBody(input);
    return body ? change('fleet',body,token) : fail('Check the fleet action and its details.',400);
  }
  if (type === 'publishing') {
    const body = publishingBody(input);
    return body ? change('publishing',body,token) : fail('Check the publishing action and its details.',400);
  }
  if (type === 'settlements') {
    const body = settlementBody(input, hostedWebsite());
    return body ? change('settlements', body, token) : fail('Check the settlement action, references and required fields.',400);
  }
  if (type === 'pricing') {
    const body = pricingBody(input);
    return body ? change('pricing',body,token) : fail('Check prices, terms and the effective date.',400);
  }
  if (type === 'setup') {
    const body = setupBody(input, hostedWebsite());
    if (!body) return fail('Check the service, action and evidence.',400);
    if (action === 'DESK') {
      const query = body.kitchenId ? '?kitchenId=' + encodeURIComponent(body.kitchenId) : '';
      return change('commercial/work' + query,undefined,token);
    }
    return change('commercial/work',body,token);
  }
  if (type === 'finance') {
    const body = financeBody(input);
    return body ? change('finance', body, token) : fail('Check the finance action and its details.', 400);
  }
  if (type === 'orders') {
    const body = orderBody(input);
    if (!body) return fail('Check the order reference and report details.',400);
    return change('orders',body,token);
  }
  if (type === 'support' && action === 'SYNC_CONTACTS') return syncContacts(token);
  if (type === 'support' || type === 'customers') {
    const body = type === 'support' ? supportBody(input) : customerBody(input);
    if (!body) return fail('Check the request details before continuing.', 400);
    return change(type, body, token);
  }
  if (action === 'PHONE_SEARCH') return change('operations/search', fields(input, ['phone']), token);
  if (action === 'TASK') return change('operations/task', fields(input, ['id','ownerId','stage','version']), token);
  if (action === 'DEPARTMENT') return change('departments', { name: input.name }, token);
  if (action === 'INVITE') return change('staff/invite', fields(input, ['name','email','departmentId','grants']), token);
  if (action === 'ROLE' && (id === undefined || validId(id))) {
    return change(id ? 'roles/' + id : 'roles', fields(input, ['name','permissions']), token);
  }
  if (staffActions.has(action) && validId(id)) {
    return change('staff/' + id, fields(input, ['action','departmentId','grants']), token);
  }
  if (type === 'applications') return applicationReview(input, token);
  if (type === 'controls' && controlActions.has(action)) {
    const photo = action.endsWith('_PHOTO');
    if (!validId(input.kitchenId) || !validVersion(input.version) || !validText(input.reason)
      || (photo && !validId(input.photoId))) return fail('Check the kitchen, decision and review reason.', 400);
    return change('kitchen-controls', fields(input, ['action','kitchenId','version','reason', ...(photo ? ['photoId'] : [])]), token, true);
  }
  if (!endpoints.get(type)?.includes(action) || !validId(id)) return fail('Invalid review action.', 400);
  const body = { action };
  if (action === 'APPROVE') {
    if (input.verified !== true) return fail('Verify the details first.', 400);
    body.verified = true;

  }
  if (action === 'REJECT' || action === 'SUSPEND') {
    body.reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (body.reason.length < 10 || body.reason.length > 300) return fail('Give a reason in 10–300 characters.', 400);
  }
  return change(type + '/' + id, body, token, true);
}
