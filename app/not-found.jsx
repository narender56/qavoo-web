import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap readable content-block">
      <h1>Page not found</h1>
      <p><Link href="/">Go to the Qavoo homepage</Link></p>
    </div>
  );
}
