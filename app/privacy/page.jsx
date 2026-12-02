import { Policy } from '../../components/policy';
import { policies } from '../../lib/policies.mjs';

export const metadata = { title: 'Privacy notice' };

export default function PrivacyPage() {
  return <Policy policy={policies['/privacy']} />;
}
