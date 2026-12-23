import Link from 'next/link';
import PartnerTerms from '../../../components/partner-terms';
import { kitchenTerms, kitchenTermsVersion } from '../../../lib/kitchen-terms.mjs';

export const metadata = {
  title: 'Kitchen terms and food safety',
  description: 'The hygiene rules, surprise checks and responsibilities every Qavoo kitchen accepts.',
};

export default function KitchenTermsPage() {
  return <PartnerTerms eyebrow="Kitchen partners" title="Kitchen terms and food safety"
    lead="What every kitchen agrees to before selling on Qavoo." version={kitchenTermsVersion}
    terms={kitchenTerms} highlighted={['checks', 'responsibility']}>
    <p><Link className="button" href="/partner">See how to sign up</Link></p>
  </PartnerTerms>;
}
