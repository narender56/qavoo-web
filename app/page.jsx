import Image from 'next/image';
import Link from 'next/link';
import { AppStoreLinks } from '../components/app-store-links';
import { Intro } from '../components/intro';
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
      <section className="wrap partner-callout" aria-labelledby="partner-heading">
        <div className="partner-callout-copy">
          <p className="partner-callout-kicker">For home kitchens</p>
          <h2 id="partner-heading">{site.publicPlanTitle || 'Join Qavoo as a kitchen partner'}</h2>
          <p>{site.publicPlanDescription || `Sell the food you already cook well. ${joiningTerms(launch)}${launch?.commission ? '' : ' You pay a commission only on completed orders.'}`}</p>
          <CommissionHighlight launch={launch} />
          <div className="partner-callout-actions">
            <Link className="button button-light" href="/partner#kitchen-application">Sign up online</Link>
            <Link className="partner-callout-link" href="/partner">See how it works</Link>
          </div>
          <p className="partner-callout-app">Or sign up in the Qavoo Partner app</p>
          <AppStoreLinks site={site} partner />
        </div>
        <Image src="/assets/kitchen.jpg" alt="Paneer curry with rice" width={504} height={504} unoptimized />
      </section>
    </>
  );
}
