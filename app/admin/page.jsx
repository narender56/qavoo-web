import { connection } from 'next/server';
import { hostedWebsite } from '../../lib/service-origin.mjs';
import { AdminEnvironment } from './environment';
import { Dashboard } from './dashboard';
import './admin.css';

export const metadata = { title: 'Staff workspace', robots: { index: false, follow: false } };

export default async function AdminPage() {
  await connection();
  return <AdminEnvironment hosted={hostedWebsite()}><Dashboard /></AdminEnvironment>;
}
