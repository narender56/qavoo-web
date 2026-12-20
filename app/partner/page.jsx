import { publishedLaunch } from '../../lib/launch.mjs';
import { EnquiryPage } from '../../components/enquiry-page';
import { publishedSite } from '../../lib/published-site.mjs';
import { partnerApi } from '../../lib/partner-api.mjs';
import { hostedWebsite } from '../../lib/service-origin.mjs';

export const metadata = { title: 'Become a kitchen partner' };

export default async function PartnerPage({ searchParams }) {
  const { received } = await searchParams;
  const [site,launch,capabilities] = await Promise.all([
    publishedSite(),publishedLaunch(),hostedWebsite() ? null : partnerApi('/capabilities'),
  ]);
  const partnerWizard = capabilities?.data?.features?.includes('partnerSignupWizard')
    ? {mapsKey:process.env.ADMIN_GOOGLE_MAPS_API_KEY?.trim() || '',commission:launch?.commission} : null;
  return <EnquiryPage path="/partner" reference={received} {...{site,launch,partnerWizard}} />;
}
