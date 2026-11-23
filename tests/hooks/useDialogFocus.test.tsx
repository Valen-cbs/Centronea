/** @vitest-environment happy-dom */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import UnsavedChangesModal from '../../src/components/admin/UnsavedChangesModal.jsx';
import { useDialogFocus } from '../../src/hooks/useDialogFocus.js';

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

it('limita Escape al último diálogo y devuelve el foco al anterior en el commit de cierre', () => {
  const focusAfterDismissal = vi.fn();
  function Dialog({ name, onClose, children }: { name: string; onClose: () => void; children: ReactNode }) {
    const dialogRef = useRef<HTMLDivElement>(null);
    useDialogFocus({ isOpen: true, dialogRef, onClose });
    return <div ref={dialogRef} role="dialog" aria-label={name} tabIndex={-1}>{children}</div>;
  }
  function Fixture() {
    const [lower, setLower] = useState(false);
    const [upper, setUpper] = useState(false);
    useLayoutEffect(() => {
      if (lower && !upper) focusAfterDismissal(document.activeElement);
    }, [lower, upper]);
    return <>
      <button onClick={() => setLower(true)}>Abrir</button>
      {lower && <Dialog name="Primero" onClose={() => setLower(false)}>
        <button onClick={() => setUpper(true)}>Superponer</button>
      </Dialog>}
      {upper && <Dialog name="Segundo" onClose={() => setUpper(false)}><button>Confirmar</button></Dialog>}
    </>;
  }
  render(<Fixture />);
  const opener = screen.getByRole('button', { name: 'Abrir' });
  opener.focus();
  fireEvent.click(opener);
  const lower = screen.getByRole('button', { name: 'Superponer' });
  fireEvent.click(lower);
  const upper = screen.getByRole('button', { name: 'Confirmar' });
  expect(document.activeElement).toBe(upper);
  lower.focus();
  expect(document.activeElement).toBe(upper);
  fireEvent.keyDown(upper, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'Segundo' })).toBeNull();
  expect(document.activeElement).toBe(lower);
  expect(focusAfterDismissal).toHaveBeenLastCalledWith(lower);
  fireEvent.keyDown(lower, { key: 'Escape' });
  expect(document.activeElement).toBe(opener);
});
