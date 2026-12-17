import type { CardBrand } from '../card/detect-brand';

/** Logo simplificado de la marca detectada (SVG en línea, sin peticiones extra). */
export function CardBrandLogo({ brand }: { brand: CardBrand | null }) {
  if (brand === 'VISA') {
    return (
      <svg role="img" aria-label="VISA" width="48" height="30" viewBox="0 0 48 30">
        <rect width="48" height="30" rx="4" fill="#1a1f71" />
        <text
          x="24"
          y="20"
          textAnchor="middle"
          fill="#ffffff"
          fontFamily="Arial, sans-serif"
          fontSize="13"
          fontStyle="italic"
          fontWeight="700"
        >
          VISA
        </text>
      </svg>
    );
  }
  if (brand === 'MASTERCARD') {
    return (
      <svg role="img" aria-label="Mastercard" width="48" height="30" viewBox="0 0 48 30">
        <rect width="48" height="30" rx="4" fill="#252525" />
        <circle cx="19" cy="15" r="9" fill="#eb001b" />
        <circle cx="29" cy="15" r="9" fill="#f79e1b" fillOpacity="0.9" />
      </svg>
    );
  }
  return null;
}
