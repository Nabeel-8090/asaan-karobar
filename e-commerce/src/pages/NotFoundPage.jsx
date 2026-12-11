import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section className="page-message">
      <p className="eyebrow">404 · PAGE NOT FOUND</p>
      <h1>This page wandered off.</h1>
      <p>Let’s get you back to something good.</p>
      <Link className="button button-primary" to="/">Back to the store</Link>
    </section>
  );
}
