/** @vitest-environment happy-dom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ChatAgent from '../../src/components/ChatAgent.jsx';
vi.mock('../../src/components/chat/ChatWindow.jsx', () => ({ default: ({ isOpen, onClose }) => isOpen ? <button onClick={onClose}>Cerrar chat de prueba</button> : null }));
afterEach(() => { cleanup(); sessionStorage.clear(); });
it('permite cerrar, reabrir y volver a montar el chat', async () => {
  sessionStorage.clear();
  const view = render(<ChatAgent />);
  fireEvent.click(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }));
  fireEvent.click(await screen.findByText('Cerrar chat de prueba'));
  expect(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).disabled).toBe(false);
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).parentElement);
  view.unmount();
  render(<ChatAgent />);
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).parentElement);
  fireEvent.click(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }));
  expect(await screen.findByText('Cerrar chat de prueba')).toBeDefined();
});
