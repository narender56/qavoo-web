import { Dashboard } from './dashboard';
import './admin.css';

export const metadata = { title: 'Staff workspace', robots: { index: false, follow: false } };

export default function AdminPage() {
  return <Dashboard />;
}
