import { Policy } from '../../components/policy';
import { policies } from '../../lib/policies.mjs';
import { publishedSite, withPublishedPolicy } from '../../lib/published-site.mjs';

export const metadata = { title: 'Privacy notice' };

export default async function PrivacyPage() {
  const site = await publishedSite();
  return <Policy policy={withPublishedPolicy(policies['/privacy'],site.privacyWebsite)} />;
}
