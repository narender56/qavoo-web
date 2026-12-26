import Image from 'next/image';
import Link from 'next/link';
import { AppStoreLinks } from '../components/app-store-links';
import { Intro } from '../components/intro';
import { JumpLink } from '../components/jump-link';
import { CommissionHighlight } from '../components/kitchen-pricing';
import { MealPriceExamples } from '../components/meal-price-examples';
import { joiningTerms, publishedLaunch } from '../lib/launch.mjs';
import { cityNames, publishedSite } from '../lib/published-site.mjs';

const steps = [
  ['Find a kitchen nearby', 'Set your location and see which kitchens serve your neighbourhood.'],
  ['Choose your meal', 'Pick your dishes, then collect your order from the kitchen when it’s ready.'],
  ['Pay by UPI', 'The kitchen receives your order after payment succeeds. Follow confirmation and progress in the app.'],
];

export default async function HomePage() {
  const [site, launch] = await Promise.all([publishedSite(), publishedLaunch()]);
  const cities = cityNames(site.serviceCities);
  return (
    <>
      <section className="home-hero">
        <Image className="home-hero-photo" src="/assets/hyderabad-biryani-hero.jpg" alt="" width={1672} height={941} loading="eager" fetchPriority="high" unoptimized />
        <div className="wrap home-hero-inner">
          <div className="home-hero-copy">
            <Intro
              kicker={cities.length ? 'Serving ' + cities.join(', ') : 'Starting in Hyderabad'}
              title={<>Home-cooked food.<br /><em>Made nearby.</em></>}
              lead="Order from neighbourhood kitchens at the menu prices they set. See fees and taxes before you pay."
            />
            <AppStoreLinks site={site}/>
            <div className="actions">
              <JumpLink className="button" to="prices">Compare example prices</JumpLink>
              <Link className="button button-hero-secondary" href="/join">Join as a partner</Link>
            </div>
          </div>
        </div>
      </section>
      <MealPriceExamples />
      <section className="wrap hygiene" aria-labelledby="hygiene-title">
        <Image src="/assets/kitchen.jpg" alt="A meal being prepared in a home kitchen" width={504} height={504} unoptimized />
        <div>
          <h2 id="hygiene-title">Know who’s cooking</h2>
          <p>Food hygiene matters. Check the kitchen’s profile for contact and food licence details where listed. If you have questions about how a dish is prepared or what goes into it, ask the kitchen before ordering.</p>
        </div>
      </section>
      <section className="how how-home" id="how">
        <div className="wrap">
          <h2>From the kitchen to your table</h2>
          <ol className="steps">
            {steps.map(([title, copy]) => (
              <li key={title}><h3>{title}</h3><p>{copy}</p></li>
            ))}
          </ol>
        </div>
      </section>
      <section className="wrap partner-callout" aria-labelledby="partner-heading">
        <div>
          <h2 id="partner-heading">Join Qavoo as a partner</h2>
          <p>{site.deliveryPartnersEnabled ? 'Cook at home and sell your food, or deliver food in your area.' : 'Cook at home and sell your food.'} {joiningTerms(launch)}</p>
          <Link className="button button-light" href="/join">Join as a partner</Link>
        </div>
        <CommissionHighlight launch={launch} />
      </section>
    </>
  );
}
