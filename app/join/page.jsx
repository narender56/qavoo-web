import Link from 'next/link';
import { AppStoreLinks } from '../../components/app-store-links';
import { Intro } from '../../components/intro';
import { CommissionHighlight } from '../../components/kitchen-pricing';
import { joiningTerms, publishedLaunch } from '../../lib/launch.mjs';
import { publishedSite } from '../../lib/published-site.mjs';

export async function generateMetadata() {
  const { deliveryPartnersEnabled } = await publishedSite();
  return {
    title: 'Join as a partner',
    description: deliveryPartnersEnabled
      ? 'Cook at home and sell your food, or deliver food in your area. Both use the Qavoo Partner app.'
      : 'Cook at home and sell your food with the Qavoo Partner app.',
  };
}

export default async function JoinPage() {
  const [site, launch] = await Promise.all([publishedSite(), publishedLaunch()]);
  return (
    <div className="wrap join-page">
      <Intro kicker="Partners" title="Join Qavoo as a partner" lead={site.deliveryPartnersEnabled ? 'Cook or deliver. Both use the same Qavoo Partner app.' : 'Cook at home and sell your food with the Qavoo Partner app.'} />
      <div className="partner-choices">
        <section className="partner-choice" aria-labelledby="join-kitchen">
          <p className="partner-choice-kicker">Kitchen partner</p>
          <h2 id="join-kitchen">{site.publicPlanTitle || 'Cook at home and sell your food'}</h2>
          <p>{site.publicPlanDescription || `Sell the food you already cook well. ${joiningTerms(launch)}${launch?.commission ? '' : ' You pay a commission only on completed orders.'}`}</p>
          <CommissionHighlight launch={launch} />
          <div className="partner-choice-actions">
            <Link className="button" href="/partner">See how it works</Link>
          </div>
        </section>
        {site.deliveryPartnersEnabled && <section className="partner-choice" aria-labelledby="join-delivery">
          <p className="partner-choice-kicker">Delivery partner</p>
          <h2 id="join-delivery">Deliver food in your area</h2>
          <p>Sign up in the Qavoo Partner app. Deliveries are coming soon.</p>
          <ul>
            <li>You’re 18 or older</li>
            <li>Bicycle or slow e-scooter: keep a photo ID ready, such as PAN or voter ID</li>
            <li>Motorbike or scooter: keep your driving licence, RC and insurance ready</li>
          </ul>
          <div className="partner-choice-actions">
            <Link href="/partner/delivery-terms">Read the delivery partner terms</Link>
          </div>
        </section>}
      </div>
      <div className="join-app">
        <p>Get the Qavoo Partner app</p>
        <AppStoreLinks site={site} partner />
      </div>
    </div>
  );
}
