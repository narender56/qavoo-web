import Link from 'next/link';
import { kitchenTerms, kitchenTermsVersion } from '../../../lib/kitchen-terms.mjs';
import '../partner.css';

export const metadata = {
  title: 'Kitchen terms and food safety',
  description: 'The hygiene rules, surprise checks and responsibilities every Qavoo kitchen accepts.',
};

export default function KitchenTermsPage() {
  return <article className="kp">
    <header className="wrap kp-page-head">
      <p className="eyebrow">Kitchen partners</p>
      <h1>Kitchen terms and food safety</h1>
      <p className="lead">What every kitchen agrees to before selling on Qavoo.</p>
      <p className="kp-note">Draft for legal review before launch · Version {kitchenTermsVersion}</p>
    </header>
    <div className="wrap kp-terms">
      <nav className="kp-toc" aria-label="On this page">
        <strong>On this page</strong>
        <ul>{kitchenTerms.map(([id, title]) => <li key={id}><a href={'#' + id}>{title}</a></li>)}</ul>
      </nav>
      <div className="kp-article">
        {kitchenTerms.map(([id, title, content]) => <section key={id} id={id}
          className={id === 'checks' || id === 'responsibility' ? 'kp-key' : undefined}>
          <h2>{title}</h2>
          {content.map((item, index) => Array.isArray(item)
            ? <ul key={index}>{item.map(rule => <li key={rule}>{rule}</li>)}</ul>
            : <p key={index}>{item}</p>)}
        </section>)}
        <p><Link className="button" href="/partner#kitchen-application">Sign up your kitchen</Link></p>
      </div>
    </div>
  </article>;
}
