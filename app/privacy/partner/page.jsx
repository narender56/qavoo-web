import { Policy } from '../../../components/policy';
import { policies } from '../../../lib/policies.mjs';

const policy = policies['/privacy/partner'];

export const metadata = { title: policy.title, description: policy.note };

export default function PartnerPrivacyPage() {
  return <Policy policy={policy} />;
}
