/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChatAgent from '../../src/components/ChatAgent.jsx';

vi.mock('../../src/components/CentroAIRobot.jsx', () => ({ default: () => <span>Robot</span> }));

afterEach(() => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
});

it('expande CentroAI solo al entrar a la landing y lo desliza al costado tras scrollear', async () => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  const { unmount } = render(<MemoryRouter initialEntries={['/']}><ChatAgent /></MemoryRouter>);
  const button = screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' });
  expect(button.parentElement.className).toContain('w-[calc(100vw-1.5rem)]');
  expect(screen.getByText('¿Dudas con tu auto?').className).toContain('block');

  Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 });
  fireEvent.scroll(window);
  await waitFor(() => expect(button.parentElement.className).toContain('w-[123px]'));
  expect(button.className).toContain('pl-2 sm:pl-3 pr-3 sm:pr-5 py-2 sm:py-2.5 rounded-full');
  expect(button.className).not.toContain('w-full');
  unmount();

  render(<MemoryRouter initialEntries={['/auto/example']}><ChatAgent /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).parentElement.className)
    .not.toContain('w-[calc(100vw-1.5rem)]');
});
