import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section aria-labelledby="not-found-title">
      <h1 id="not-found-title">Página no encontrada</h1>
      <p>
        <Link to="/">Volver a los productos</Link>
      </p>
    </section>
  );
}
