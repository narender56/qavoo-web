import PartnerTerms from '../../../components/partner-terms';
import { deliveryTerms, deliveryTermsVersion } from '../../../lib/delivery-terms.mjs';

export const metadata = {
  title: 'Delivery partner terms',
  description: 'The documents, road safety and food rules every Qavoo delivery partner accepts.',
};

export default function DeliveryTermsPage() {
  return <PartnerTerms eyebrow="Delivery partners" title="Delivery partner terms"
    lead="What you agree to when you sign up in the Qavoo Partner app." version={deliveryTermsVersion}
    terms={deliveryTerms} highlighted={['start', 'responsibility']} />;
}
