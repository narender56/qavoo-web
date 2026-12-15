import { publishedLaunch } from '../../lib/launch.mjs';
import { EnquiryPage } from '../../components/enquiry-page';
import { publishedSite } from '../../lib/published-site.mjs';

export const metadata = { title: 'Become a kitchen partner' };

export default async function PartnerPage({ searchParams }) {
  const { received } = await searchParams;
  const site = await publishedSite();
  return <EnquiryPage path="/partner" reference={received} site={site} launch={await publishedLaunch()} />;
}
