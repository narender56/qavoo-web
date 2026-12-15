import { feeTerms, publishedLaunch } from '../../lib/launch.mjs';
import { Policy } from '../../components/policy';
import { policies } from '../../lib/policies.mjs';
import { publishedSite, withOperationalDefaults, withPublishedPolicy } from '../../lib/published-site.mjs';

export const metadata = { title: 'Terms and conditions' };

export const dynamic = 'force-dynamic';
export default async function TermsPage() {
  const [site, facts] = await Promise.all([publishedSite(), publishedLaunch()]);
  const base = policies['/terms'];
  const policy = withPublishedPolicy({ ...base, sections:withOperationalDefaults(base.sections,site) }, site.generalTerms);
  return <Policy policy={{ ...policy, sections:[...policy.sections,
    ['Customer charges',feeTerms(facts)],
  ]}}/>;
}
