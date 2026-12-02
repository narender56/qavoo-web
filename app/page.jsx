import Image from 'next/image';
import Link from 'next/link';
import { Intro } from '../components/intro';

const dishes = [
  ['idli-sambar.jpg', 'Idli & sambar', 'Steamed idli served with sambar and chutney'],
  ['lemon-rice.jpg', 'Lemon rice & chana', 'Lemon rice and chickpeas with a bowl of raita'],
  ['dal-makhani.jpg', 'Dal makhani', 'Creamy black lentils in a serving bowl'],
];

const steps = [
  ['Find a kitchen nearby', 'Set your location and see which kitchens serve your neighbourhood.'],
  ['Send an order request', 'Pick your dishes and choose pickup or kitchen delivery where available.'],
  ['Pay after acceptance', 'Once the kitchen accepts, pay by UPI in the app to confirm your order.'],
];

export default function HomePage() {
  return (
    <>
      <section className="home-hero">
        <Image className="home-hero-photo" src="/assets/hyderabad-biryani-hero.jpg" alt="" width={1672} height={941} loading="eager" fetchPriority="high" unoptimized />
        <div className="wrap home-hero-inner">
          <div className="home-hero-copy">
            <Intro
              kicker="Starting in Hyderabad"
              title={<>Home-cooked food.<br /><em>Made nearby.</em></>}
              lead="Discover dishes from neighbourhood kitchens and order for pickup or delivery where available."
            />
            <div className="actions">
              <a className="button" href="#how">Explore how Qavoo works</a>
              <Link className="button button-hero-secondary" href="/partner">Cook with us</Link>
            </div>
          </div>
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
      <section className="food-section">
        <div className="wrap">
          <div className="section-heading">
            <h2>What’s cooking near you</h2>
            <p>Example dishes from neighbourhood menus.</p>
          </div>
          <div className="dish-grid">
            {dishes.map(([file, label, alt]) => (
              <figure className="dish" key={file}>
                <Image src={`/assets/${file}`} alt={alt} width={504} height={504} unoptimized />
                <figcaption>{label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
      <section className="wrap partner-callout">
        <div>
          <h2>Make room for another plate.</h2>
          <p>Cook for your neighbourhood on your terms. Tell us about your kitchen and the food you love to make.</p>
        </div>
        <Link className="button button-light" href="/partner">Become a partner</Link>
      </section>
    </>
  );
}
