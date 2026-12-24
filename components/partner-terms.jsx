import { isValidElement } from 'react';
import '../app/partner/partner.css';
import { JumpLink } from './jump-link';

export default function PartnerTerms({ eyebrow, title, lead, version, terms, highlighted, children }) {
  return <article className="kp">
    <header className="wrap kp-page-head">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="lead">{lead}</p>
      {version && <p className="kp-note">Draft for legal review before launch · Version {version}</p>}
    </header>
    <div className="wrap kp-terms">
      <nav className="kp-toc" aria-label="On this page">
        <strong>On this page</strong>
        <ul>{terms.map(([id, title]) => <li key={id}><JumpLink to={id}>{title}</JumpLink></li>)}</ul>
      </nav>
      <div className="kp-article">
        {terms.map(([id, title, content]) => <section key={id} id={id} className={highlighted.includes(id) ? 'kp-key' : undefined}>
          <h2>{title}</h2>
          {content.map((item, index) => isValidElement(item) ? item : Array.isArray(item)
            ? <ul key={index}>{item.map(rule => <li key={rule}>{rule}</li>)}</ul>
            : <p key={index}>{item}</p>)}
        </section>)}
        {children}
      </div>
    </div>
  </article>;
}
