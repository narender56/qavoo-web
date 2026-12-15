import { Dashboard } from './dashboard';
import './admin.css';

export const metadata = { title: 'Kitchen reviews', robots: { index: false, follow: false } };

export default function AdminPage() {
  return <Dashboard />;
}
