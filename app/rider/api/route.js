import { NextResponse } from 'next/server';
import { intakeBody, riderAuth, riderJobBody, trackerBody } from '../../../lib/fleet.mjs';
import { workspaceRequest } from '../../../lib/service-origin.mjs';
import { partnerApi } from '../../../lib/partner-api.mjs';

const cookie = 'qavoo_rider';
const validToken = value => typeof value === 'string' && /^[a-f\d]{64}$/.test(value);
const reply = (data,status = 200,retryAfter) =>
  NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store',...(retryAfter && {'Retry-After':retryAfter})}});



function grant(request,result,token = '') {
  result.cookies.set(cookie,token,{httpOnly:true,sameSite:'strict',secure:request.nextUrl.protocol === 'https:',
    path:'/rider/api',maxAge:token ? 28800 : 0});
  return result;
}

function jobs(data) {
  const { rider, jobs, activeJob, history, nextCursor, payouts, earnings, asOf } = data;
  return {rider,jobs,activeJob,history,nextCursor,payouts,earnings,asOf};
}

function failure({error,status,retryAfter,code},message = error) {
  return reply({error:message,code},status || 502,retryAfter);
}

export async function GET(request) {
  if (!workspaceRequest(request)) return reply({error:'Open this page from the configured Qavoo website.'},403);
  if (request.nextUrl.searchParams.get('view') === 'zones') {
    const result = await partnerApi('/rider/applications');
    return result.data ? reply({zones:(result.data.zones ?? []).map(({id,name}) => ({id,name}))})
      : failure(result,'Could not load available rider zones.');
  }
  const token = request.cookies.get(cookie)?.value;
  if (!validToken(token)) return reply({error:'Sign in to your rider workspace.'},401);
  const query = new URLSearchParams();
  for (const key of ['before','limit','mode']) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) query.set(key,value);
  }
  const result = await partnerApi('/rider/jobs' + (query.size ? '?' + query : ''),undefined,token);
  if (result.status === 401) return grant(request,failure(result));
  return result.data ? reply(jobs(result.data)) : failure(result);
}

export async function POST(request) {
  if (!workspaceRequest(request)) return reply({error:'Open this page from the configured Qavoo website.'},403);
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 8192 || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return reply({error:'Invalid request.'},400);
  }
  const data = await request.json().catch(() => null);
  const invalid = () => reply({error:'Check the required details.'},400);
  if (!data || typeof data !== 'object') return invalid();
  if (data.action === 'LOGIN' || data.action === 'ACTIVATE') {
    const fields = riderAuth(data.action,data);
    if (!fields) return invalid();
    const result = await partnerApi('/rider/auth',fields);
    if (!result.data) return failure(result,[401,403].includes(result.status) ? 'Could not verify access. Check your credentials.' : result.error);
    if (!validToken(result.data.token)) return reply({error:'Could not finish signing in.'},502);
    return grant(request,reply({signedIn:true}),result.data.token);
  }
  if (data.action === 'APPLY') {
    const fields = intakeBody(data);
    if (!fields) return invalid();
    const result = await partnerApi('/rider/applications',fields);
    return result.data ? reply({id:result.data.id,status:result.data.status}) : failure(result);
  }
  if (['STATUS','CORRECT','APPEAL','APPEAL_SUSPENSION'].includes(data.action)) {
    const fields = trackerBody(data);
    if (!fields) return invalid();
    const result = await partnerApi('/rider/application-status',fields);
    if (!result.data) return failure(result);
    const {id,version,status,vehicle,reason,actions} = result.data.application ?? result.data;
    const suspension = result.data.suspension;
    return reply({id,version,status,vehicle,reason,actions, ...(suspension && {suspension:{
      appealStatus:suspension.appealStatus,reason:suspension.reason,appealReason:suspension.appealReason,decisionReason:suspension.decisionReason,
    }})});
  }
  const token = request.cookies.get(cookie)?.value;
  const body = riderJobBody(data);
  if (!body) return invalid();
  if (body.action === 'LOGOUT') {
    if (validToken(token)) await partnerApi('/rider/jobs',body,token);
    return grant(request,reply({signedOut:true}));
  }
  if (!validToken(token)) return reply({error:'Sign in to your rider workspace.'},401);
  const result = await partnerApi('/rider/jobs',body,token);
  if (result.status === 401) return grant(request,failure(result));
  return result.data ? reply(result.data.job ? {job:result.data.job} : result.data.rider ? {rider:result.data.rider} : {saved:true}) : failure(result);
}
