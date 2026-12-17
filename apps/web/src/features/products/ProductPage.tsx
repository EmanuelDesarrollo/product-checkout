import { useParams } from 'react-router';

/** Detalle del producto. Placeholder: se implementa en la tarea 8 (feat/web-product-page). */
export function ProductPage() {
  const { productId } = useParams();
  return <h1 data-product-id={productId}>Producto</h1>;
}
