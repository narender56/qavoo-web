import { Policy } from '../../../components/policy';
import { policies } from '../../../lib/policies.mjs';
import { publishedSite, withPublishedPolicy } from '../../../lib/published-site.mjs';

const policy = policies['/privacy/customer'];

export const metadata = { title: policy.title, description: policy.note };

export default async function CustomerPrivacyPage() {
  const site = await publishedSite();
  return <Policy policy={withPublishedPolicy(policy,site.privacyCustomer)} />;
}
