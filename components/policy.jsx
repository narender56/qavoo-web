import Link from 'next/link';
import { Intro } from './intro';
import { accountDeletionUrl } from '../lib/contact-topics.mjs';

export function Policy({ policy }) {
  return (
    <article className="wrap readable content-block">
      <Intro kicker="Qavoo policies" title={policy.title} lead={policy.note} />
      {policy.sections.map(([title, copy]) => (
        <section key={title}><h2>{title}</h2><p>{copy}</p></section>
      ))}
      {policy.links?.map(([href, label]) => (
        <p key={href}><Link href={href}>{label}</Link></p>
      ))}
      {policy.accountDeletion && (
        <p><Link href={accountDeletionUrl}>Request account deletion</Link></p>
      )}
      <Link className="button button-outline" href="/contact">Contact us</Link>
    </article>
  );
}
