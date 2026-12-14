import Image from 'next/image';
import Link from 'next/link';
import { Intro } from '../../components/intro';

export const metadata = { title: 'About us and our mission' };

export default function AboutPage() {
  return (
    <>
      <section className="wrap hero">
        <div className="hero-copy">
          <Intro
            kicker="About Qavoo"
            title={<>Good meals bring<br /><em>neighbours closer.</em></>}
            lead="Qavoo is a neighbourhood marketplace for home-cooked food. We’re starting in Hyderabad with a simple idea. The next meal you love might be cooking just around the corner."
          />
        </div>
        <figure className="hero-image">
          <Image src="/assets/kitchen.jpg" alt="Food being prepared in a home kitchen" width={504} height={504} unoptimized />
        </figure>
      </section>
      <section className="how" id="mission">
        <div className="wrap readable content-block">
          <h2>Our mission</h2>
          <p>Make it easier for people to find a meal cooked nearby, and give home cooks a way to serve their own neighbourhoods.</p>
          <h3>For the people who cook</h3>
          <p>Plan your menu around the dishes you do best. You decide when to take requests and whether you can offer delivery.</p>
          <h3>For the people who order</h3>
          <p>Know who’s making your meal, see your total and pickup or kitchen delivery options, and follow your order in the app after paying by UPI.</p>
          <Link className="button" href="/partner">Partner with us</Link>
        </div>
      </section>
    </>
  );
}
