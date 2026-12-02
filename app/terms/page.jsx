import { Policy } from '../../components/policy';
import { policies } from '../../lib/policies.mjs';

export const metadata = { title: 'Terms and conditions' };

export default function TermsPage() {
  return <Policy policy={policies['/terms']} />;
}
