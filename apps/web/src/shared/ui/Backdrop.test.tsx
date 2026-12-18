import { fireEvent, render, screen } from '@testing-library/react';
import { Backdrop } from './Backdrop';

describe('Backdrop', () => {
  const renderBackdrop = () => {
    const onClose = jest.fn();
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const view = render(
      <Backdrop title="Resumen" onClose={onClose}>
        <p>Contenido</p>
      </Backdrop>,
    );
    return { ...view, onClose, opener };
  };

  it('is a modal dialog that receives the focus and locks the page scroll', () => {
    renderBackdrop();
    const dialog = screen.getByRole('dialog', { name: 'Resumen' });

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('closes with Escape, the close button or a tap on the back layer', () => {
    const { onClose, container } = renderBackdrop();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(container.querySelector('[aria-hidden="true"]')!);

    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('restores the focus and the scroll when it closes', () => {
    const { unmount, opener } = renderBackdrop();

    unmount();

    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });
});
