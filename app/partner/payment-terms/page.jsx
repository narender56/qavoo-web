import { Policy } from '../../../components/policy';
import { policies } from '../../../lib/policies.mjs';

export const metadata = { title: 'Partner payment and settlement terms' };

export default function PartnerPaymentTermsPage() {
  return <Policy policy={policies['/partner/payment-terms']} />;
}
