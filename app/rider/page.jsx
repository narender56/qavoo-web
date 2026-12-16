import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { workspaceHost } from '../../lib/service-origin.mjs';
import { RiderWorkspace } from './workspace';
import './rider.css';

export const metadata = { title:'Rider workspace',robots:{index:false,follow:false} };

export default async function RiderPage() {
  const request = await headers();
  if (!workspaceHost(request)) notFound();
  return <RiderWorkspace />;
}
