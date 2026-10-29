/** @vitest-environment happy-dom */
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import UnsavedChangesModal from '../../src/components/admin/UnsavedChangesModal.jsx';

it('confina Tab, restaura el foco y permite cerrar con Escape sin desplazar la página', () => {
  const scroll = vi.spyOn(window, 'scrollTo');
  function Fixture() {
    const [open, setOpen] = useState(false);
    return <><button onClick={() => setOpen(true)}>Abrir</button><UnsavedChangesModal isOpen={open} onClose={() => setOpen(false)} onDiscard={() => {}} /></>;
  }
  render(<Fixture />);
  const opener = screen.getByRole('button', { name: 'Abrir' });
  opener.focus();
  fireEvent.click(opener);
  const first = screen.getByRole('button', { name: 'Salir sin guardar' });
  const last = screen.getByRole('button', { name: 'Continuar editando' });
  expect(document.activeElement).toBe(last);
  first.focus();
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(last);
  fireEvent.keyDown(last, { key: 'Tab' });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(scroll).not.toHaveBeenCalled();
  scroll.mockRestore();
});
