import { publishedLaunch } from '../../lib/launch.mjs';
import { PartnerPage as Partner } from '../../components/partner-page';
import { publishedSite } from '../../lib/published-site.mjs';
import './partner.css';

export const metadata = { title: 'Become a kitchen partner' };

export default async function PartnerPage() {
  const [site, launch] = await Promise.all([publishedSite(), publishedLaunch()]);
  return <Partner {...{site,launch}} />;
}
