import { Link, Outlet } from 'react-router';
import styles from './App.module.css';

/** Layout común: cabecera con la marca y el contenido de la ruta actual. */
export function App() {
  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <Link to="/" className={styles.brand}>
          Product Checkout
        </Link>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
