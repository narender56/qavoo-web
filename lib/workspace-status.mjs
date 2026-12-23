export async function responseData(response) {
  return response.json().catch(() => null);
}

export function responseStatus(response, data) {
  const retryAfter = response.headers.get('retry-after');
  const kind = data?.kind === 'offline' ? 'offline' : [429,503].includes(response.status) ? 'busy' : undefined;
  return { status:response.status, kind, retryAfter,
    ...(typeof data?.code === 'string' && { code:data.code }) };
}

export function workspaceMessage(result) {
  if (result.code === 'HOSTED_VIEW_LIMIT') return 'This view is too large to load safely. Open an individual record or contact support.';
  if (result.kind === 'offline') return 'Connection interrupted. Check your connection and try again.';
  if (result.kind === 'busy') return 'The service is busy. Check again shortly.';
  return result.error || 'The service could not confirm the latest update.';
}
