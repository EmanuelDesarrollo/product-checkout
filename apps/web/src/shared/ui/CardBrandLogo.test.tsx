import { render, screen } from '@testing-library/react';
import { CardBrandLogo } from './CardBrandLogo';

describe('CardBrandLogo', () => {
  it.each([
    ['VISA', 'VISA'],
    ['MASTERCARD', 'Mastercard'],
  ] as const)('shows the %s logo', (brand, name) => {
    render(<CardBrandLogo brand={brand} />);

    expect(screen.getByRole('img', { name })).toBeInTheDocument();
  });

  it('renders nothing when no brand was detected', () => {
    const { container } = render(<CardBrandLogo brand={null} />);

    expect(container).toBeEmptyDOMElement();
  });
});
