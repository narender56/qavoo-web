import { publishedLaunch } from '../../lib/launch.mjs';
import { EnquiryPage } from '../../components/enquiry-page';
import { publishedSite } from '../../lib/published-site.mjs';
import { partnerApi } from '../../lib/partner-api.mjs';
import '../../components/partner-wizard.css';

export const metadata = { title: 'Become a kitchen partner' };

export default async function PartnerPage({ searchParams }) {
  const { received } = await searchParams;
  const [site, launch, service] = await Promise.all([
    publishedSite(), publishedLaunch(), partnerApi('/capabilities'),
  ]);
  const phoneVerification = Array.isArray(service.data?.features) &&
    service.data.features.includes('onboardingPhoneVerification');
  return <EnquiryPage path="/partner" reference={received} {...{site,launch,phoneVerification}} />;
}
