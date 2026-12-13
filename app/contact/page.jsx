import { EnquiryPage } from '../../components/enquiry-page';
import { accountDeletionSlug } from '../../lib/contact-topics.mjs';

export const metadata = { title: 'Contact us' };

export default async function ContactPage({ searchParams }) {
  const { received, topic } = await searchParams;
  return <EnquiryPage path="/contact" reference={received} deleteAccount={topic === accountDeletionSlug} initialTopic={topic === 'privacy-request' ? 'Privacy request' : undefined} />;
}
