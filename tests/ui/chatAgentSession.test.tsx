/** @vitest-environment happy-dom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ChatAgent from '../../src/components/ChatAgent.jsx';
import type ChatWindow from '../../src/components/chat/ChatWindow.jsx';
vi.mock('../../src/components/chat/ChatWindow.jsx', () => ({
  default: ({ isOpen, onClose }: React.ComponentProps<typeof ChatWindow>) =>
    isOpen ? <button onClick={onClose}>Cerrar chat de prueba</button> : null,
}));
afterEach(() => { cleanup(); sessionStorage.clear(); });

function launcherButton() {
  return screen.getByRole<HTMLButtonElement>('button', { name: 'Abrir asistente virtual CentroAI' });
}

function hoverLauncher() {
  const launcher = launcherButton().parentElement;
  if (!launcher) throw new Error('Falta el contenedor del botón de CentroAI');
  fireEvent.mouseEnter(launcher);
}

it('permite cerrar, reabrir y volver a montar el chat', async () => {
  sessionStorage.clear();
  const view = render(<ChatAgent />);
  fireEvent.click(launcherButton());
  fireEvent.click(await screen.findByText('Cerrar chat de prueba'));
  expect(launcherButton().disabled).toBe(false);
  hoverLauncher();
  view.unmount();
  render(<ChatAgent />);
  hoverLauncher();
  fireEvent.click(launcherButton());
  expect(await screen.findByText('Cerrar chat de prueba')).toBeDefined();
});
