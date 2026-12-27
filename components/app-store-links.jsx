import { safeLink } from '../lib/published-site.mjs';

// A link published in Admin is used first, then the one from the environment.
export function AppStoreLinks({ site = {}, partner = false }) {
  const { env } = process;
  const stores = partner ? [
    { name: 'Google Play', url: site.partnerAndroidUrl || safeLink(env.QAVOO_PARTNER_GOOGLE_PLAY_URL) },
    { name: 'App Store', url: site.partnerIosUrl || safeLink(env.QAVOO_PARTNER_APP_STORE_URL) },
  ] : [
    { name: 'Google Play', url: site.customerAndroidUrl || safeLink(env.QAVOO_GOOGLE_PLAY_URL) },
    { name: 'App Store', url: site.customerIosUrl || safeLink(env.QAVOO_APP_STORE_URL) },
  ];
  return (
    <ul className="app-store-links" aria-label={partner ? 'Qavoo Partner downloads' : 'Qavoo app downloads'}>
      {stores.map(({ name, url }) => {
        const label = (
          <>
            <span className="app-store-caption">{url ? 'Download on' : 'Coming soon on'}</span>
            <span className="app-store-name">{name}</span>
          </>
        );
        return (
          <li key={name}>
            {url ? (
              <a className="app-store-badge" href={url}>{label}</a>
            ) : (
              <span className="app-store-badge">{label}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
