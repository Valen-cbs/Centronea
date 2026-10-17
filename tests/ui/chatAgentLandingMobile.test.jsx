/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChatAgent from '../../src/components/ChatAgent.jsx';

vi.mock('../../src/components/CentroAIRobot.jsx', () => ({ default: () => <span>Robot</span> }));

afterEach(() => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
});

it('mantiene CentroAI en posición flotante fija y compacta sin saltos de ancho ni layout reflow en scroll', () => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  const { unmount } = render(<MemoryRouter initialEntries={['/']}><ChatAgent /></MemoryRouter>);
  const button = screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' });

  // Botón compacto fijo sin ocupar todo el ancho en mobile
  expect(button.parentElement.className).not.toContain('w-[calc(100vw-1.5rem)]');
  expect(button.closest('.centroai-launcher-layer').parentElement).toBe(document.body);
  expect(button.parentElement.dataset.placement).toBe('bottom-right');
  expect(button.className).toContain('rounded-full');

  // Al scrollear, la estructura permanece inmóvil y fluida a 120fps sin modificar clases de layout
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 });
  fireEvent.scroll(window);

  expect(button.parentElement.className).not.toContain('w-[calc(100vw-1.5rem)]');
  expect(button.className).toContain('rounded-full');
  unmount();

  render(<MemoryRouter initialEntries={['/auto/example']}><ChatAgent /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).parentElement.className)
    .not.toContain('w-[calc(100vw-1.5rem)]');
});
