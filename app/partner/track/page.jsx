import Link from 'next/link';
import { Tracker } from './tracker';
import '../../../components/partner-wizard.css';

export const metadata = { title: 'Track your kitchen application', robots: { index: false, follow: false } };

export default function TrackingPage() {
  return <div className="wrap tracking partner-related">
    <Link href="/partner">← Kitchen partners</Link>
    <h1>Track your application</h1>
    <Tracker />
    <p>Need help with your reference or phone number? <Link href="/contact?topic=kitchen-location">Contact us</Link>.</p>
  </div>;
}
