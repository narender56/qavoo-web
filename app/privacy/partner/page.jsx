import { Policy } from '../../../components/policy';
import { policies } from '../../../lib/policies.mjs';
import { publishedSite, withPublishedPolicy } from '../../../lib/published-site.mjs';
import '../../partner/partner.css';

const policy = policies['/privacy/partner'];

export const metadata = { title: policy.title, description: policy.note };

export default async function PartnerPrivacyPage() {
  const site = await publishedSite();
  const current = withPublishedPolicy(policy,site.privacyPartner);
  return <Policy className="partner-related" policy={current} />;
}
