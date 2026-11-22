/** @vitest-environment happy-dom */
import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { useUnsavedNavigation } from '../../src/hooks/useUnsavedNavigation.js';
import UnsavedChangesModal from '../../src/components/admin/UnsavedChangesModal.jsx';

function Editor({ persist }: { persist: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const navigation = useUnsavedNavigation({ isDirty: Boolean(text), isSaving: saving });
  const save = async () => {
    setSaving(true);
    try {
      await persist();
      setText('');
      navigation.proceed();
    } catch { /* El borrador y el destino siguen pendientes. */ }
    finally { setSaving(false); }
  };
  return <>
    <input aria-label="Borrador" value={text} onChange={event => setText(event.target.value)} />
    <button onClick={() => navigation.requestNavigation('/other')}>Otra herramienta</button>
    <UnsavedChangesModal isOpen={navigation.isOpen} isSaving={saving} onClose={navigation.cancel} onDiscard={navigation.discard} onSaveAndExit={save} />
  </>;
}

function setup(persist: () => Promise<void> = vi.fn().mockResolvedValue(undefined)) {
  const router = createMemoryRouter([
    { path: '/editor', element: <Editor persist={persist} /> },
    { path: '/before', element: <h1>Anterior</h1> },
    { path: '/other', element: <h1>Otra herramienta</h1> },
  ], { initialEntries: ['/before', '/editor', '/other'], initialIndex: 1 });
  render(<RouterProvider router={router} />);
  fireEvent.change(screen.getByLabelText('Borrador'), { target: { value: 'Cambios propios' } });
  return router;
}

it.each([-1, 1])('protege navegación de historial %s; cancelar conserva el borrador y descartar respeta el destino', async direction => {
  const router = setup();
  await act(async () => { await router.navigate(direction); });
  await screen.findByRole('dialog');
  expect(router.state.location.pathname).toBe('/editor');
  fireEvent.click(screen.getByRole<HTMLButtonElement>('button', { name: 'Continuar editando' }));
  expect(screen.getByLabelText<HTMLInputElement>('Borrador').value).toBe('Cambios propios');
  await act(async () => { await router.navigate(direction); });
  fireEvent.click(await screen.findByRole('button', { name: 'Salir sin guardar' }));
  await waitFor(() => expect(router.state.location.pathname).toBe(direction === -1 ? '/before' : '/other'));
});

it('espera la persistencia antes de continuar y bloquea el descarte durante el guardado', async () => {
  const { promise, resolve } = Promise.withResolvers<void>();
  const router = setup(() => promise);
  await act(async () => { await router.navigate(-1); });
  fireEvent.click(await screen.findByRole('button', { name: 'Guardar y salir' }));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Salir sin guardar' }).disabled).toBe(true);
  expect(router.state.location.pathname).toBe('/editor');
  await act(async () => resolve());
  await waitFor(() => expect(router.state.location.pathname).toBe('/before'));
});

it('un fallo al guardar conserva el destino bloqueado y permite continuar editando', async () => {
  const router = setup(vi.fn().mockRejectedValue(new Error('SQL unavailable')));
  await act(async () => { await router.navigate(-1); });
  fireEvent.click(await screen.findByRole('button', { name: 'Guardar y salir' }));
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Continuar editando' }).disabled).toBe(false));
  fireEvent.click(screen.getByRole<HTMLButtonElement>('button', { name: 'Continuar editando' }));
  expect(router.state.location.pathname).toBe('/editor');
  expect(screen.getByLabelText<HTMLInputElement>('Borrador').value).toBe('Cambios propios');
});
