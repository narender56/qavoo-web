import Image from 'next/image';
import Link from 'next/link';
import { AppStoreLinks } from '../components/app-store-links';
import { Intro } from '../components/intro';
import { MealPriceExamples } from '../components/meal-price-examples';
import { cityNames, publishedSite } from '../lib/published-site.mjs';

const steps = [
  ['Find a kitchen nearby', 'Set your location and see which kitchens serve your neighbourhood.'],
  ['Choose your meal', 'Pick your dishes and choose pickup or delivery by the kitchen where available.'],
  ['Pay by UPI', 'The kitchen receives your order after payment succeeds. Follow confirmation and progress in the app.'],
];

export default async function HomePage() {
  const site = await publishedSite();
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
              <a className="button" href="#prices">Compare example prices</a>
              <Link className="button button-hero-secondary" href="/partner">Cook with us</Link>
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
      <section className="wrap partner-callout">
        <div>
          <h2>{site.publicPlanTitle || 'Grow your kitchen with Qavoo'}</h2>
          <p>{site.publicPlanDescription || 'Launch costs ₹0 to apply, ₹0 to set up yourself and ₹0 per month. Pay 0% order commission during launch, whether you cook at home or run a restaurant.'}</p>
        </div>
        <Link className="button button-light" href="/partner">Join Qavoo for free</Link>
      </section>
    </>
  );
}
