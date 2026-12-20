import { Policy } from '../../../components/policy';
import { policies } from '../../../lib/policies.mjs';
import { publishedSite, withPublishedPolicy } from '../../../lib/published-site.mjs';
import { hostedWebsite } from '../../../lib/service-origin.mjs';
import '../../../components/partner-wizard.css';

const policy = policies['/privacy/partner'];

export const metadata = { title: policy.title, description: policy.note };

export default async function PartnerPrivacyPage() {
  const site = await publishedSite();
  const current = withPublishedPolicy(policy,site.privacyPartner);
  return <Policy className="partner-related" policy={hostedWebsite() ? current : {...current,sections:[...current.sections,
    ['Local signup preview', 'The local signup preview accepts sample documents and photos to test application review. Selected files transfer when you submit. Review files are private to authorised staff and are separate from anything published on the kitchen page. The preview records a test receipt. Choose sample files and enter payout account details only through approved Partner setup.'],
  ]}} />;
}
