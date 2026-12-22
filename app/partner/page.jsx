import { publishedLaunch } from '../../lib/launch.mjs';
import { PartnerPage as Partner } from '../../components/partner-page';
import { publishedSite } from '../../lib/published-site.mjs';
import { partnerApi } from '../../lib/partner-api.mjs';
import './partner.css';

export const metadata = { title: 'Become a kitchen partner' };

export default async function PartnerPage() {
  const [site, launch, service] = await Promise.all([
    publishedSite(), publishedLaunch(), partnerApi('/capabilities'),
  ]);
  const phoneVerification = Array.isArray(service.data?.features) &&
    service.data.features.includes('onboardingPhoneVerification');
  return <Partner {...{site,launch,phoneVerification}} />;
}
