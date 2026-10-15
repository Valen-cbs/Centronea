/** @vitest-environment happy-dom */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ChatAgent from '../../src/components/ChatAgent.jsx';
vi.mock('../../src/components/CentroAIRobot.jsx', () => ({ default: () => null }));
vi.mock('../../src/components/CentroAIPeekingRobot.jsx', () => ({ default: () => <div>Invitación automática</div> }));
vi.mock('../../src/components/chat/ChatWindow.jsx', () => ({ default: ({ isOpen, onClose }) => isOpen ? <button onClick={onClose}>Cerrar chat de prueba</button> : null }));
afterEach(() => { cleanup(); sessionStorage.clear(); });
it('opening the main button suppresses invitations after closing and remounting', async () => {
  sessionStorage.clear();
  const view = render(<ChatAgent />);
  fireEvent.click(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }));
  fireEvent.click(await screen.findByText('Cerrar chat de prueba'));
  expect(sessionStorage.getItem('centroai_peek_has_interacted')).toBe('true');
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).parentElement);
  await waitFor(() => expect(screen.queryByText('Invitación automática')).toBeNull());
  view.unmount();
  render(<ChatAgent />);
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).parentElement);
  expect(screen.queryByText('Invitación automática')).toBeNull();
});
