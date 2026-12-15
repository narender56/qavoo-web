import { EnquiryPage } from '../../components/enquiry-page';
import { accountDeletionSlug } from '../../lib/contact-topics.mjs';
import { publishedSite } from '../../lib/published-site.mjs';

export const metadata = { title: 'Contact us' };

export default async function ContactPage({ searchParams }) {
  const { received, topic } = await searchParams;
  const initialTopic = topic === 'privacy-request' ? 'Privacy request'
    : topic === 'kitchen-location' ? 'Kitchen or partnership' : undefined;
  return <EnquiryPage path="/contact" reference={received} site={await publishedSite()} deleteAccount={topic === accountDeletionSlug} initialTopic={initialTopic} />;
}
