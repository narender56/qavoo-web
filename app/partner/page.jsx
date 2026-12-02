import { EnquiryPage } from '../../components/enquiry-page';

export const metadata = { title: 'Become a kitchen partner' };

export default async function PartnerPage({ searchParams }) {
  const { received } = await searchParams;
  return <EnquiryPage path="/partner" reference={received} />;
}
