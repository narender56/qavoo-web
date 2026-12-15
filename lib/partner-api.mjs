const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function localOrigin(value) {
  try {
    const url = new URL(value);
    return localHosts.has(url.hostname) && ['http:', 'https:'].includes(url.protocol)
      && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
      ? url.origin : null;
  } catch {
    return null;
  }
}

const errors = {
  PARTNER_APPLICATION_INVALID: 'Check the kitchen details and try again.',
  PARTNER_APPLICATION_CONFLICT: 'An application already exists for these details. Contact Qavoo for help.',
  PARTNER_LOCATION_REQUEST_INVALID: 'Check the new address and map pin.',
  PARTNER_OPEN_ORDERS: 'Complete or resolve active paid orders before suspending this kitchen.',
  PARTNER_OPEN_PICKUPS: 'Complete outstanding pickups before changing this location.',
  PARTNER_REVIEW_INVALID: 'Check the decision, map pin and reason.',
  PARTNER_REVIEW_CONFLICT: 'Check for an existing partner with this phone number or a previous decision. Refresh before continuing.',
  PARTNER_NOT_APPROVED: 'This kitchen is not approved.',
};

export async function partnerApi(path, body) {
  const origin = localOrigin(process.env.QAVOO_API_URL);
  const admin = path.startsWith('/admin/');
  const token = process.env.QAVOO_ADMIN_TOKEN;
  const unavailable = { error: 'The partner service is unavailable. Please try again.' };
  if (!origin || (admin && (!token || token.length < 32))) return unavailable;
  try {
    const response = await fetch(origin + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        ...(admin && { Authorization: 'Bearer ' + token }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    const data = await response.json();
    if (response.ok && data && typeof data === 'object') return { data };
    if (Object.hasOwn(errors, data?.code)) return { error: errors[data.code] };
    if (response.status === 429) return { error: 'Too many attempts. Please try again later.' };
    return unavailable;
  } catch {
    return unavailable;
  }
}
