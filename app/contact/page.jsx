import { EnquiryPage } from '../../components/enquiry-page';

export const metadata = { title: 'Contact us' };

export default async function ContactPage({ searchParams }) {
  const { received } = await searchParams;
  return <EnquiryPage path="/contact" reference={received} />;
}
