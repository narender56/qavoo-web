import Link from 'next/link';
import { Intro } from './intro';

export function Policy({ policy }) {
  return (
    <article className="wrap readable content-block">
      <Intro kicker="Qavoo policies" title={policy.title} lead={policy.note} />
      {policy.sections.map(([title, copy]) => (
        <section key={title}><h2>{title}</h2><p>{copy}</p></section>
      ))}
      <Link className="button button-outline" href="/contact">Contact us</Link>
    </article>
  );
}
