const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function localOrigin(value) {
  try {
    const url = new URL(value);
    return localHosts.has(url.hostname) &&
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

// Explicit server configuration only. No fallback from a broken HTTPS deployment
// to loopback, and no upstream address derived from browser headers.
function trusted(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      url.origin === value &&
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(url.hostname) &&
      !/\.(localhost|local|internal)$/.test(url.hostname)
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

export function hostedWebsite(env = process.env) {
  return env.QAVOO_SITE_ORIGIN !== undefined || (!!env.QAVOO_API_URL && !localOrigin(env.QAVOO_API_URL));
}

export function serviceOrigin(env = process.env) {
  if (!hostedWebsite(env)) return localOrigin(env.QAVOO_API_URL);
  return trusted(env.QAVOO_SITE_ORIGIN) && trusted(env.QAVOO_API_URL);
}
