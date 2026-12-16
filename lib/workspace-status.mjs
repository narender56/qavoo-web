export function retryAfterMs(value, now = Date.now()) {
  if (!value) return undefined;
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isFinite(delay) ? Math.min(2147483647, Math.max(0, delay)) : undefined;
}

export async function responseData(response) {
  return response.json().catch(() => null);
}

export function responseStatus(response, data) {
  const retryAfter = response.headers.get('retry-after');
  const kind = data?.kind === 'offline' ? 'offline' : [429,503].includes(response.status) ? 'busy' : undefined;
  return { status:response.status, kind, retryAfter,
    ...(typeof data?.code === 'string' && { code:data.code }) };
}

export const affected = result => !!result?.error &&
  (result.kind === 'offline' || result.kind === 'busy' || !result.status || result.status >= 500);

export function workspaceMessage(result) {
  if (result.code === 'HOSTED_VIEW_LIMIT') return 'This view is too large to load safely. Open an individual record or contact support.';
  if (result.kind === 'offline') return 'Connection interrupted. Check your connection and try again.';
  if (result.kind === 'busy') return 'The service is busy. Check again shortly.';
  return result.error || 'The service could not confirm the latest update.';
}

export async function workspaceFetch(url, body, signal) {
  try {
    const deadline = AbortSignal.timeout(10000);
    const response = await fetch(url,{
      cache:'no-store',signal:signal ? AbortSignal.any([signal,deadline]) : deadline,
      ...(body && {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
    });
    const data = await responseData(response);
    if (response.ok && data && typeof data === 'object') return {data};
    const result = {...responseStatus(response,data),...(response.ok && {status:502}),error:data?.error};
    return {...result,error:result.error || workspaceMessage(result)};
  } catch {
    const result = navigator.onLine === false ? {kind:'offline'} : {error:'The request did not reach a confirmed outcome. Check again shortly.'};
    return {...result,error:result.error || workspaceMessage(result)};
  }
}

export function pollDelay(interval, failures, result, random = Math.random) {
  const backoff = Math.min(60000, interval * 2 ** Math.min(failures,5));
  const floor = Math.max(backoff, retryAfterMs(result?.retryAfter) ?? 0);
  return Math.min(2147483647, Math.ceil(floor + Math.min(backoff * 0.2, 4000) * random()));
}

// Schedule the next poll only after its predecessor has finished. Focus and
// reconnect can prompt one catch-up, without shortening an error cooldown.
export function pollWorkspace(task, interval) {
  let failures = 0;
  let next = 0;
  let stopped = false;
  let timer;
  let current;
  function schedule(delay) {
    clearTimeout(timer);
    timer = undefined;
    if (!stopped && !document.hidden && navigator.onLine !== false) timer = setTimeout(run,delay);
  }
  async function run() {
    timer = undefined;
    if (stopped || current || document.hidden || navigator.onLine === false) return;
    const wait = next - Date.now();
    if (wait > 0) return schedule(wait);
    current = new AbortController();
    const result = await task(current.signal).catch(() => ({error:'Update failed.'}));
    current = null;
    if (stopped) return;
    if (result?.code === 'HOSTED_VIEW_LIMIT') {
      // Retrying the identical oversized view on a timer will not repair it.
      stopped = true;
      return;
    }
    failures = affected(result) ? failures + 1 : 0;
    const delay = pollDelay(interval,failures,result);
    next = Date.now() + delay;
    schedule(delay);
  }
  function resume() {
    if (current || timer || document.hidden || navigator.onLine === false) return;
    schedule(Math.max(next - Date.now(),0) + 400 + Math.random() * 1100);
  }
  schedule(pollDelay(interval,0));
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('focus',resume);
  window.addEventListener('online',resume);
  return () => {
    stopped = true;
    clearTimeout(timer);
    current?.abort();
    document.removeEventListener('visibilitychange',resume);
    window.removeEventListener('focus',resume);
    window.removeEventListener('online',resume);
  };
}
