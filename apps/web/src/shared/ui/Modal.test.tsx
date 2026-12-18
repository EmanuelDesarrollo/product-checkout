import { fireEvent, render, screen } from '@testing-library/react';
import { Modal } from './Modal';

const renderModal = (onClose = jest.fn()) => {
  const opener = document.createElement('button');
  document.body.appendChild(opener);
  opener.focus();
  const view = render(
    <Modal title="Pago" onClose={onClose}>
      <input aria-label="Primero" />
      <button type="button">Último</button>
    </Modal>,
  );
  return { ...view, onClose, opener };
};

describe('Modal', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('is an accessible dialog named by its title', () => {
    renderModal();

    expect(screen.getByRole('dialog', { name: 'Pago' })).toHaveAttribute('aria-modal', 'true');
  });

  it('focuses the first field and locks the page scroll', () => {
    renderModal();

    expect(screen.getByLabelText('Primero')).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('closes with Escape and with the close button', () => {
    const { onClose } = renderModal();

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps the focus inside while tabbing', () => {
    renderModal();
    const close = screen.getByRole('button', { name: 'Cerrar' });
    const last = screen.getByRole('button', { name: 'Último' });

    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(close).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();

    screen.getByLabelText('Primero').focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByLabelText('Primero')).toHaveFocus();
  });

  it('restores the focus and the scroll when it closes', () => {
    const { unmount, opener } = renderModal();

    unmount();

    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('focuses the dialog itself when it has no fields', () => {
    render(
      <Modal title="Vacío" onClose={jest.fn()}>
        <p>Sin campos</p>
      </Modal>,
    );

    expect(screen.getByRole('button', { name: 'Cerrar' })).toHaveFocus();
  });
});
