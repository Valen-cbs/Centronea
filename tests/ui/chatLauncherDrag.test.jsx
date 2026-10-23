/** @vitest-environment happy-dom */
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ChatAgent from '../../src/components/ChatAgent.jsx';

vi.mock('../../src/components/CentroAIRobot.jsx', () => ({ default: () => <span>Robot</span> }));
vi.mock('../../src/components/CentroAIPeekingRobot.jsx', () => ({ default: () => null }));
vi.mock('../../src/components/chat/ChatWindow.jsx', () => ({ default: ({ isOpen }) => isOpen ? <div>Chat abierto</div> : null }));

let frames;
beforeEach(() => {
  frames = new Map();
  let nextFrame = 0;
  vi.stubGlobal('requestAnimationFrame', callback => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.stubGlobal('cancelAnimationFrame', id => frames.delete(id));
  vi.stubGlobal('innerWidth', 320);
  vi.stubGlobal('innerHeight', 740);
  sessionStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sessionStorage.clear(); });

function setup() {
  const view = render(<div style={{ transform: 'translateZ(0)' }}><ChatAgent /></div>);
  const button = screen.getByRole('button', { name: 'Abrir asistente virtual CentroAI' });
  const launcher = button.parentElement;
  Object.defineProperty(button, 'offsetHeight', { get: () => launcher.dataset.minimized === 'true' ? 44 : 56 });
  return { ...view, button, launcher };
}
const pointer = (x, y, id = 1) => ({ pointerId: id, clientX: x, clientY: y, button: 0, isPrimary: true, pointerType: 'mouse' });
function move(button, x, y) {
  fireEvent.pointerMove(button, pointer(x, y));
  for (const [id, callback] of frames) { frames.delete(id); callback(); }
}
function drag(button, x, y) {
  fireEvent.pointerDown(button, pointer(240, 650));
  move(button, x, y);
  fireEvent.pointerUp(button, pointer(x, y));
}

it('permite arrastrar el botón táctil inmediatamente sin abrir el chat', () => {
  const { button, launcher } = setup();
  fireEvent.pointerDown(button, { ...pointer(240, 650), pointerType: 'touch' });
  move(button, 100, 200);
  fireEvent.pointerUp(button, pointer(100, 200));
  fireEvent.click(button, { detail: 1 });
  expect(launcher.dataset.placement).toBe('top-left');
  expect(launcher.dataset.dragging).toBe('false');
  expect(screen.queryByText('Chat abierto')).toBeNull();
});

it('un toque táctil con movimiento mínimo abre el chat sin mantener presionado', async () => {
  const { button, launcher } = setup();
  fireEvent.pointerDown(button, { ...pointer(240, 650), pointerType: 'touch' });
  move(button, 248, 652);
  fireEvent.pointerUp(button, { ...pointer(248, 652), pointerType: 'touch' });
  expect(launcher.dataset.dragging).not.toBe('true');
  fireEvent.click(button, { detail: 1 });
  expect(await screen.findByText('Chat abierto')).toBeDefined();
});

it('los movimientos pequeños conservan el clic normal para abrir el chat', async () => {
  const { button, launcher } = setup();
  fireEvent.pointerDown(button, pointer(240, 650));
  move(button, 243, 651);
  fireEvent.pointerUp(button, pointer(243, 651));
  expect(launcher.dataset.dragging).not.toBe('true');
  fireEvent.click(button, { detail: 1 });
  expect(await screen.findByText('Chat abierto')).toBeDefined();
});

it.each([
  [80, 180, 'top-left'], [240, 180, 'top-right'],
  [80, 330, 'upper-middle-left'], [240, 330, 'upper-middle-right'],
  [80, 520, 'lower-middle-left'], [240, 520, 'lower-middle-right'],
  [80, 680, 'bottom-left'], [240, 680, 'bottom-right'],
])('encaja en %s,%s como %s y elimina las coordenadas libres al soltar', (x, y, corner) => {
  const { button, launcher } = setup();
  drag(button, x, y);
  expect(launcher.dataset.placement).toBe(corner);
  expect(launcher.dataset.minimized).toBe('false');
  expect(launcher.dataset.dragging).toBe('false');
  expect(launcher.style.translate).toBe('');
  expect(launcher.style.top).toBe('');
  expect(launcher.style.left).toBe('');
});

it('el gesto es circular y no abre el chat ni consume la invitación automática', async () => {
  const { button, launcher } = setup();
  const scrollY = window.scrollY;
  fireEvent.pointerDown(button, pointer(240, 650));
  move(button, 100, 200);
  expect(launcher.dataset.dragging).toBe('true');
  expect(launcher.style.top).toBe('var(--launcher-top-limit)');
  expect(launcher.style.translate).toBe('72px 52px');
  expect(launcher.style.getPropertyValue('--launcher-size')).toBe('56px');
  fireEvent.pointerUp(button, pointer(100, 200));
  fireEvent.click(button, { detail: 1 });
  expect(screen.queryByText('Chat abierto')).toBeNull();
  expect(sessionStorage.getItem('centroai_peek_has_interacted')).toBeNull();
  expect(window.scrollY).toBe(scrollY);
  fireEvent.pointerDown(button, pointer(100, 200));
  fireEvent.pointerUp(button, pointer(100, 200));
  fireEvent.click(button, { detail: 1 });
  expect(await screen.findByText('Chat abierto')).toBeDefined();
});

it.each([
  [0, 200, 'top-left'], [320, 200, 'top-right'],
  [0, 330, 'upper-middle-left'], [320, 330, 'upper-middle-right'],
  [0, 520, 'lower-middle-left'], [320, 520, 'lower-middle-right'],
  [0, 700, 'bottom-left'], [320, 700, 'bottom-right'],
])('el borde %s,%s conserva el círculo compacto en %s hasta que el usuario lo restaura', async (x, y, corner) => {
  const { button, launcher } = setup();
  drag(button, x, y);
  expect(launcher.dataset.placement).toBe(corner);
  expect(launcher.dataset.minimized).toBe('true');
  expect(launcher.style.translate).toBe('');
  expect(launcher.style.getPropertyValue('--launcher-size')).toBe('');
  fireEvent.click(button, { detail: 1 }); // Clic que puede producir el navegador al terminar el gesto.
  expect(launcher.dataset.minimized).toBe('true');
  const restore = screen.getByRole('button', { name: 'Restaurar botón de CentroAI' });
  fireEvent.click(restore, { detail: 1 });
  expect(launcher.dataset.minimized).toBe('false');
  expect(launcher.dataset.placement).toBe(corner);
  expect(screen.queryByText('Chat abierto')).toBeNull();
  fireEvent.click(button, { detail: 1 });
  expect(await screen.findByText('Chat abierto')).toBeDefined();
});

it('el círculo también se recupera arrastrándolo hacia una esquina', () => {
  const { button, launcher } = setup();
  drag(button, 0, 200);
  drag(button, 240, 680);
  expect(launcher.dataset.minimized).toBe('false');
  expect(launcher.dataset.placement).toBe('bottom-right');
});

it('el anclaje se conserva al scrollear y redimensionar, fuera de ancestros transformados', () => {
  const { button, launcher, container } = setup();
  expect(launcher.parentElement).toBe(document.body);
  expect(container.contains(launcher)).toBe(false);
  drag(button, 80, 680);
  vi.stubGlobal('innerWidth', 420);
  vi.stubGlobal('innerHeight', 600);
  fireEvent(window, new Event('resize'));
  fireEvent.scroll(window);
  expect(launcher.dataset.placement).toBe('bottom-left');
  expect(launcher.dataset.minimized).toBe('false');
  expect(launcher.style.translate).toBe('');
  expect(launcher.style.bottom).toBe('');
});

it('cancelar vuelve al anclaje anterior, incluso si estaba minimizado', () => {
  const { button, launcher } = setup();
  drag(button, 0, 200);
  fireEvent.pointerDown(button, pointer(20, 370));
  move(button, 240, 550);
  fireEvent.pointerCancel(button, pointer(240, 550));
  expect(launcher.dataset.placement).toBe('top-left');
  expect(launcher.dataset.minimized).toBe('true');
  expect(launcher.dataset.dragging).toBe('false');
  expect(launcher.style.translate).toBe('');
  expect(frames.size).toBe(0);
});

it('elimina el portal y cancela frames pendientes al desmontar', () => {
  const { button, unmount } = setup();
  fireEvent.pointerDown(button, pointer(240, 650));
  fireEvent.pointerMove(button, pointer(100, 300));
  expect(frames.size).toBe(1);
  unmount();
  expect(frames.size).toBe(0);
  expect(document.querySelector('.centroai-launcher')).toBeNull();
});

it('reserva la altura real del header y la actualiza sin modificarlo ni escuchar el scroll', () => {
  const header = document.createElement('header');
  document.body.appendChild(header);
  let bottom = 92;
  header.getBoundingClientRect = () => ({ bottom });
  const disconnect = vi.fn();
  let onHeaderResize;
  const observe = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) { this.callback = callback; }
    observe(target, options) {
      observe(target, options);
      if (target === header) onHeaderResize = this.callback;
    }
    disconnect = disconnect;
  });
  try {
    const { launcher, unmount } = setup();
    expect(observe).toHaveBeenCalledWith(header, { box: 'border-box' });
    expect(launcher.style.getPropertyValue('--launcher-header-bottom')).toBe('92px');
    bottom = 110;
    onHeaderResize();
    expect(launcher.style.getPropertyValue('--launcher-header-bottom')).toBe('110px');
    bottom = 120;
    fireEvent.scroll(window);
    expect(launcher.style.getPropertyValue('--launcher-header-bottom')).toBe('110px');
    fireEvent(window, new Event('resize'));
    expect(launcher.style.getPropertyValue('--launcher-header-bottom')).toBe('120px');
    expect(header.style.cssText).toBe('');
    unmount();
    expect(disconnect).toHaveBeenCalled();
  } finally { header.remove(); }
});

it('reserva espacio para el header, el robot y su globo incluso al arrastrar hasta el borde superior', () => {
  const header = document.createElement('header');
  header.getBoundingClientRect = () => ({ bottom: 92 });
  document.body.appendChild(header);
  try {
    const { button, launcher } = setup();
    fireEvent.pointerDown(button, pointer(240, 650));
    move(button, 100, 0);
    expect(launcher.style.top).toBe('var(--launcher-top-limit)');
    expect(launcher.style.translate).toBe('72px 0px');
    fireEvent.pointerUp(button, pointer(100, 0));
    expect(launcher.dataset.placement).toBe('top-left');
    expect(launcher.style.translate).toBe('');
    expect(launcher.style.getPropertyValue('--launcher-header-bottom')).toBe('92px');
  } finally { header.remove(); }
});
