import Image from 'next/image';
import Link from 'next/link';
import { BusinessNumber } from '../components/business-number';
import { customerEmail, partnerEmail } from '../lib/contact-emails.mjs';
import { accountDeletionUrl } from '../lib/contact-topics.mjs';
import { fssaiLicence } from '../lib/gst-numbers.mjs';
import { publishedSite } from '../lib/published-site.mjs';
import './globals.css';

export const metadata = {
  title: { default: 'Home-cooked food near you | Qavoo', template: '%s | Qavoo' },
  description: 'Discover home-cooked food from neighbourhood kitchens with Qavoo, starting in Hyderabad.',
};

export const viewport = { themeColor: '#3a1419' };
export const dynamic = 'force-dynamic';

const footerGroups = [
  ['Qavoo', [
    ['/', 'Home'],
    ['/about', 'About us'],
    ['/join', 'Join as a partner'],
    ['/partner', 'Kitchen partners'],
    ['/partner/fssai', 'FSSAI and kitchen approval'],
  ]],
  ['Help', [
    ['/faq', 'FAQ'],
    ['/contact', 'Contact us and office'],
    [accountDeletionUrl, 'Request account deletion'],
  ]],
  ['Legal', [
    ['/terms', 'Terms and conditions'],
    ['/partner/kitchen-terms', 'Kitchen terms and food safety'],
    ['/partner/payment-terms', 'Kitchen pricing and payments'],
    ['/partner/delivery-terms', 'Delivery partner terms'],
    ['/privacy/customer', 'Qavoo Customer Privacy Policy'],
    ['/privacy/partner', 'Qavoo Partner Privacy Policy'],
    ['/privacy', 'Our privacy notice'],
    ['/gst', 'GST and FSSAI numbers'],
  ]],
];

export default async function RootLayout({ children }) {
  const site = await publishedSite();
  return (
    <html lang="en-IN">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="site-header">
          <div className="wrap masthead">
            <Link className="wordmark" href="/" aria-label="Qavoo home">
              <Image src="/assets/qavoo-wordmark.png" alt="Qavoo" width={1560} height={456} unoptimized />
            </Link>
          </div>
        </header>
        <main id="main">
          {(site.maintenanceEnabled || site.bannerTitle || site.bannerMessage) && (
            <aside className="site-notices" aria-label="Qavoo notices">
              {site.maintenanceEnabled && <div className="wrap">
                <strong>Scheduled maintenance</strong>
                <p>{site.maintenanceMessage || 'Some services may be temporarily unavailable.'} <Link href="/contact">Contact us</Link></p>
              </div>}
              {(site.bannerTitle || site.bannerMessage) && <div className="wrap">
                {site.bannerTitle && <strong>{site.bannerTitle}</strong>}
                {site.bannerMessage && <p>{site.bannerMessage}</p>}
                {site.bannerLink && site.bannerLinkLabel && <a href={site.bannerLink}>{site.bannerLinkLabel}</a>}
              </div>}
            </aside>
          )}
          {children}
        </main>
        <footer className="footer">
          <nav className="wrap footer-grid" aria-label="Footer">
            {footerGroups.map(([title, links]) => [title, links.filter(([href]) =>
              href !== '/partner/delivery-terms' || site.deliveryPartnersEnabled)]).map(([title, links]) => (
              <div key={title}>
                <h2>{title}</h2>
                <ul>
                  {links.map(([href, label]) => (
                    <li key={href}><Link href={href}>{label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <div className="wrap footer-end">Qavoo · Hyderabad, India
            <div>Customers: <a href={'mailto:' + customerEmail(site)}>{customerEmail(site)}</a></div>
            <div>Partners: <a href={'mailto:' + partnerEmail}>{partnerEmail}</a></div>
            {fssaiLicence.number && <div className="footer-licence">FSSAI licence number: <BusinessNumber {...fssaiLicence} /></div>}
          </div>
        </footer>
      </body>
    </html>
  );
}
