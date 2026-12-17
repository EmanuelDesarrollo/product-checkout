import { useEffect } from 'react';
import { Link } from 'react-router';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { paths } from '../../app/routes';
import { formatMoney } from '../../shared/format/money';
import { ErrorState } from '../../shared/ui/ErrorState';
import styles from './ProductListPage.module.css';
import {
  fetchProducts,
  selectAllProducts,
  selectProductsListError,
  selectProductsListStatus,
} from './products.slice';

/** Pantalla inicial: catálogo de productos con su precio y stock. */
export function ProductListPage() {
  const dispatch = useAppDispatch();
  const products = useAppSelector(selectAllProducts);
  const status = useAppSelector(selectProductsListStatus);
  const error = useAppSelector(selectProductsListError);

  // Se recarga cada vez que se entra, así el stock se ve actualizado tras una compra.
  useEffect(() => {
    void dispatch(fetchProducts());
  }, [dispatch]);

  const loadingFirstTime = status === 'loading' && products.length === 0;

  return (
    <section aria-labelledby="products-title">
      <h1 id="products-title" className={styles.title}>
        Productos
      </h1>

      {loadingFirstTime && (
        <p role="status" className={styles.muted}>
          Cargando productos…
        </p>
      )}
      {status === 'failed' && (
        <ErrorState error={error} onRetry={() => void dispatch(fetchProducts())} />
      )}
      {status === 'succeeded' && products.length === 0 && (
        <p className={styles.muted}>No hay productos disponibles.</p>
      )}

      <ul className={styles.grid}>
        {products.map((product, index) => (
          <li key={product.id}>
            <Link to={paths.product(product.id)} className={styles.card}>
              <img
                src={product.imageUrl}
                alt={product.name}
                width={600}
                height={600}
                className={styles.image}
                // La primera imagen suele verse sin hacer scroll: no se difiere.
                loading={index === 0 ? 'eager' : 'lazy'}
              />
              <div className={styles.body}>
                <h2 className={styles.name}>{product.name}</h2>
                <p className={styles.price}>
                  {formatMoney(product.priceInCents, product.currency)}
                </p>
                <p className={product.stock > 0 ? styles.stock : styles.soldOut}>
                  {product.stock > 0 ? `${product.stock} disponibles` : 'Agotado'}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
