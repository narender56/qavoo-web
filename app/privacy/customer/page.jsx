import { Policy } from '../../../components/policy';
import { policies } from '../../../lib/policies.mjs';

const policy = policies['/privacy/customer'];

export const metadata = { title: policy.title, description: policy.note };

export default function CustomerPrivacyPage() {
  return <Policy policy={policy} />;
}
