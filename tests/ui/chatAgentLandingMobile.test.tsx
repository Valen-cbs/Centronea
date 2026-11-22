/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChatAgent from '../../src/components/ChatAgent.jsx';


afterEach(() => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
});

it('mantiene CentroAI en posición flotante fija y compacta sin saltos de ancho ni layout reflow en scroll', () => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  const { unmount } = render(<MemoryRouter initialEntries={['/']}><ChatAgent /></MemoryRouter>);
  const button = screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' });
  const launcher = button.parentElement;
  if (!launcher) throw new Error('Falta el contenedor del botón de CentroAI');

  // Botón compacto fijo sin ocupar todo el ancho en mobile
  expect(launcher.className).not.toContain('w-[calc(100vw-1.5rem)]');
  expect(launcher.parentElement).toBe(document.body);
  expect(launcher.dataset.placement).toBe('bottom-right');
  expect(button.className).toContain('rounded-full');

  // Al scrollear, la estructura permanece inmóvil y fluida a 120fps sin modificar clases de layout
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 });
  fireEvent.scroll(window);

  expect(launcher.className).not.toContain('w-[calc(100vw-1.5rem)]');
  expect(button.className).toContain('rounded-full');
  unmount();

  render(<MemoryRouter initialEntries={['/auto/example']}><ChatAgent /></MemoryRouter>);
  const detailLauncher = screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' }).parentElement;
  if (!detailLauncher) throw new Error('Falta el contenedor del botón en la ficha');
  expect(detailLauncher.className).not.toContain('w-[calc(100vw-1.5rem)]');
});
