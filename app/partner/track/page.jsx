import Link from 'next/link';
import { AppStoreLinks } from '../../../components/app-store-links';
import { publishedSite } from '../../../lib/published-site.mjs';
import '../partner.css';

export const metadata = { title: 'Check your kitchen application' };

export default async function ApplicationStatusPage() {
  const site = await publishedSite();
  return <div className="kp">
    <div className="wrap kp-status-page">
      <div>
        <p className="eyebrow">Already applied?</p>
        <h1>Check your status in the app</h1>
        <p className="lead">Download Qavoo Partner to see where your application is, add missing documents and hear back from our team.</p>
        <AppStoreLinks site={site} partner />
        <ul className="kp-need">
          <li>Open Qavoo Partner and choose Check status</li>
          <li>Enter the reference we gave you when you signed up</li>
        </ul>
        <p className="kp-muted">Lost your reference, or can’t use the app? <Link href="/contact?topic=kitchen-location">Contact us</Link>.</p>
      </div>
      <div className="kp-phone" aria-hidden="true">
        <span className="kp-logo" />
        <strong>Your application</strong>
        <ol><li className="done">Received</li><li className="done">Under review</li><li>Approved</li><li>Kitchen setup</li></ol>
      </div>
    </div>
  </div>;
}
