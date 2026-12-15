export function googleMapLink(value) {
  try {
    const { protocol, hostname, username, password, port, pathname } = new URL(value);
    if (protocol !== 'https:' || username || password || port) return false;
    const mapsHost = ['goo.gl', 'maps.google.com', 'maps.google.co.in', 'www.google.com', 'www.google.co.in'].includes(hostname);
    return hostname === 'maps.app.goo.gl' || (mapsHost && /^\/maps(\/|$)/.test(pathname));
  } catch {
    return false;
  }
}
