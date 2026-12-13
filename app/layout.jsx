import Image from 'next/image';
import Link from 'next/link';
import { accountDeletionUrl } from '../lib/contact-topics.mjs';
import './globals.css';

export const metadata = {
  title: { default: 'Home-cooked food near you | Qavoo', template: '%s | Qavoo' },
  description: 'Discover home-cooked food from neighbourhood kitchens with Qavoo, starting in Hyderabad.',
};

export const viewport = { themeColor: '#3a1419' };

const footerGroups = [
  ['Qavoo', [
    ['/', 'Home'],
    ['/about', 'About us & our mission'],
    ['/partner', 'Partner with us'],
  ]],
  ['Help', [
    ['/faq', 'FAQ'],
    ['/contact', 'Contact us'],
    [accountDeletionUrl, 'Request account deletion'],
    ['/contact#office', 'Office location'],
  ]],
  ['Legal', [
    ['/terms', 'Terms and conditions'],
    ['/partner/payment-terms', 'Partner payment terms'],
    ['/privacy/customer', 'Qavoo Customer Privacy Policy'],
    ['/privacy/partner', 'Qavoo Partner Privacy Policy'],
    ['/privacy', 'Website privacy notice'],
  ]],
];

export default function RootLayout({ children }) {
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
        <main id="main">{children}</main>
        <footer className="footer">
          <nav className="wrap footer-grid" aria-label="Footer">
            {footerGroups.map(([title, links]) => (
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
          <div className="wrap footer-end">Qavoo · Hyderabad, India</div>
        </footer>
      </body>
    </html>
  );
}
