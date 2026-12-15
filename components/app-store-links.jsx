export function AppStoreLinks({ site = {}, partner = false }) {
  const stores = [
    { name: 'Google Play', url: partner ? site.partnerAndroidUrl : site.customerAndroidUrl || process.env.QAVOO_GOOGLE_PLAY_URL },
    { name: 'App Store', url: partner ? site.partnerIosUrl : site.customerIosUrl || process.env.QAVOO_APP_STORE_URL },
  ];
  if (partner && !stores.some(store => store.url)) return null;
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
