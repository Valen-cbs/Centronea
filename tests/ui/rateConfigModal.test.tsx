/** @vitest-environment happy-dom */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import RateConfigModal from '../../src/components/admin/RateConfigModal.jsx';
const mocks = vi.hoisted(() => ({ enqueue: vi.fn(), update: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('../../src/contexts/ConfigContext.jsx', () => ({ useConfig: () => ({ usdToArsRate: 1545, updateUsdToArsRate: mocks.update }) }));
vi.mock('../../src/contexts/ToastContext.jsx', () => ({ useToast: () => ({ success: mocks.success, error: mocks.error }) }));
vi.mock('../../src/services/adminWork.js', () => ({
  adminWork: { enqueue: mocks.enqueue, subscribe: () => () => {}, snapshot: () => [] },
}));
vi.mock('../../src/hooks/useAdminWork.js', () => ({ useAdminWork: () => [] }));
beforeEach(() => vi.clearAllMocks());
it('evita guardar valores vacíos o sin cambios y guarda la nueva cotización', async () => {
  const close = vi.fn();
  mocks.enqueue.mockResolvedValue('operation');
  render(<RateConfigModal onClose={close} />);
  const save = screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Guardar' });
  const input = screen.getByRole('spinbutton', { name: /Nueva cotización/ });
  expect(save.disabled).toBe(true);
  fireEvent.change(input, { target: { value: '' } });
  expect(save.disabled).toBe(true);
  fireEvent.change(input, { target: { value: '1600' } });
  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mocks.enqueue).toHaveBeenCalledWith(expect.objectContaining({ kind: 'rate', value: 1600, keys: ['config:usd_to_ars_rate'] }));
  expect(mocks.update).not.toHaveBeenCalled();
});
it('conserva el valor escrito si falla el guardado', async () => {
  const close = vi.fn();
  mocks.enqueue.mockRejectedValue(new Error('falló'));
  render(<RateConfigModal onClose={close} />);
  const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: /Nueva cotización/ });
  fireEvent.change(input, { target: { value: '1600' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(mocks.error).toHaveBeenCalled());
  expect(input.value).toBe('1600');
  expect(close).not.toHaveBeenCalled();
});

it('ajusta con arrastre vertical, botones y teclado sin guardar automáticamente', () => {
  render(<RateConfigModal onClose={vi.fn()} />);
  const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: /Nueva cotización/ });
  const field = input.closest('.rate-config-field');
  assertTestValue(field, "field");
  fireEvent.pointerDown(field, { pointerId: 1, clientY: 200, button: 0 });
  fireEvent.pointerMove(field, { pointerId: 1, clientY: 68 });
  fireEvent.pointerUp(field, { pointerId: 1 });
  expect(input.value).toBe('1548');
  fireEvent.click(screen.getByRole('button', { name: 'Disminuir cotización' }));
  expect(input.value).toBe('1547');
  fireEvent.keyDown(input, { key: 'ArrowUp' });
  expect(input.value).toBe('1548');
  fireEvent.pointerDown(field, { pointerId: 2, clientY: 68, button: 0 });
  fireEvent.pointerMove(field, { pointerId: 2, clientY: 200 });
  fireEvent.pointerUp(field, { pointerId: 2 });
  expect(input.value).toBe('1545');
  fireEvent.change(input, { target: { value: '1' } });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(input.value).toBe('1');
  expect(mocks.enqueue).not.toHaveBeenCalled();
});

it('aumenta al scrollear hacia arriba y disminuye hacia abajo sin desplazar la página', () => {
  render(<RateConfigModal onClose={vi.fn()} />);
  const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: /Nueva cotización/ });
  const wheel = input.closest('.rate-config-wheel');
  assertTestValue(wheel, "wheel");
  expect(fireEvent.wheel(wheel, { deltaY: -20, cancelable: true })).toBe(false);
  expect(input.value).toBe('1546');
  fireEvent.wheel(input, { deltaY: 20 });
  expect(input.value).toBe('1545');
  fireEvent.wheel(wheel, { deltaY: 0, deltaX: 20 });
  expect(input.value).toBe('1545');
  fireEvent.change(input, { target: { value: '1' } });
  fireEvent.wheel(wheel, { deltaY: 20 });
  expect(input.value).toBe('1');
  expect(mocks.enqueue).not.toHaveBeenCalled();
});

it('bloquea los gestos del fondo, la cabecera y la rueda y restaura el scroll al cerrar', () => {
  document.body.style.overflow = 'auto';
  document.documentElement.style.overscrollBehavior = 'contain';
  const { unmount } = render(<RateConfigModal onClose={vi.fn()} />);
  const dialog = screen.getByRole('dialog');
  const backdrop = dialog.querySelector('.rate-config-backdrop');
  const title = screen.getByRole('heading', { name: 'Cotización del dólar' });
  const wheel = dialog.querySelector('.rate-config-wheel');
  expect(document.body.style.overflow).toBe('hidden');
  expect(document.documentElement.style.overflow).toBe('hidden');
  for (const target of [backdrop, title, wheel]) {
    expect(fireEvent.wheel(requireTestValue(target, "target"), { deltaY: 40, cancelable: true })).toBe(false);
    fireEvent.touchStart(requireTestValue(target, "target"), { touches: [{ clientY: 200 }] });
    expect(fireEvent.touchMove(requireTestValue(target, "target"), { touches: [{ clientY: 100 }], cancelable: true })).toBe(false);
    expect(fireEvent.touchMove(requireTestValue(target, "target"), { touches: [{ clientY: 250 }], cancelable: true })).toBe(false);
  }
  unmount();
  expect(document.body.style.overflow).toBe('auto');
  expect(document.documentElement.style.overflow).toBe('');
  expect(document.documentElement.style.overscrollBehavior).toBe('contain');
  document.body.style.overflow = '';
  document.documentElement.style.overscrollBehavior = '';
});

it('permite desplazar una tarjeta alta pero contiene el gesto al llegar a sus bordes', () => {
  render(<RateConfigModal onClose={vi.fn()} />);
  const title = screen.getByRole('heading', { name: 'Cotización del dólar' });
  const card = title.closest('.rate-config-card');
  assertTestValue(card, "card");
  Object.defineProperties(card, { clientHeight: { value: 300 }, scrollHeight: { value: 500 } });
  expect(fireEvent.wheel(title, { deltaY: 40, cancelable: true })).toBe(true);
  expect(fireEvent.wheel(title, { deltaY: -40, cancelable: true })).toBe(false);
  card.scrollTop = 200;
  expect(fireEvent.wheel(title, { deltaY: 40, cancelable: true })).toBe(false);
  expect(fireEvent.wheel(title, { deltaY: -40, cancelable: true })).toBe(true);
  fireEvent.touchStart(title, { touches: [{ clientY: 200 }] });
  expect(fireEvent.touchMove(title, { touches: [{ clientY: 100 }], cancelable: true })).toBe(false);
  expect(fireEvent.touchMove(title, { touches: [{ clientY: 150 }], cancelable: true })).toBe(true);
});

it('ajusta desde los valores vecinos y cancela el arrastre sin seguir cambiando el importe', () => {
  render(<RateConfigModal onClose={vi.fn()} />);
  const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: /Nueva cotización/ });
  const wheel = input.closest('.rate-config-wheel');
  assertTestValue(wheel, 'rate wheel');
  const next = wheel.querySelector('[data-rate-offset="1"]');
  assertTestValue(next, "next");
  fireEvent.pointerDown(next, { pointerId: 1, clientY: 200, button: 0 });
  fireEvent.pointerUp(wheel, { pointerId: 1 });
  expect(input.value).toBe('1546');
  fireEvent.pointerDown(next, { pointerId: 2, clientY: 200, button: 0 });
  fireEvent.pointerMove(wheel, { pointerId: 3, clientY: 68 });
  expect(input.value).toBe('1546');
  fireEvent.pointerMove(wheel, { pointerId: 2, clientY: 68 });
  expect(input.value).toBe('1549');
  fireEvent.pointerCancel(wheel, { pointerId: 2 });
  fireEvent.pointerMove(wheel, { pointerId: 2, clientY: 24 });
  expect(input.value).toBe('1549');
  expect(mocks.enqueue).not.toHaveBeenCalled();
});

it('sigue el gesto y recorre más filas al soltar rápido que al soltar despacio o hacer una pausa', () => {
  const frames: FrameRequestCallback[] = [];
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => frames.push(callback));
  const { unmount } = render(<RateConfigModal onClose={vi.fn()} />);
  try {
    const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: /Nueva cotización/ });
    const wheel = requireTestValue(input.closest('.rate-config-wheel'), 'rate wheel');
    const drag = (moveAt: number, releaseAt: number) => {
      const events = [
        [createEvent.pointerDown(wheel, { pointerId: 1, clientY: 200, button: 0 }), 100],
        [createEvent.pointerMove(wheel, { pointerId: 1, clientY: 156 }), moveAt],
        [createEvent.pointerUp(wheel, { pointerId: 1, clientY: 156 }), releaseAt],
      ] as const;
      for (const [event, timestamp] of events) {
        Object.defineProperty(event, 'timeStamp', { value: timestamp });
        fireEvent(wheel, event);
      }
    };

    drag(400, 405);
    expect(input.value).toBe('1546');
    expect(wheel.classList.contains('is-gliding')).toBe(false);
    fireEvent.change(input, { target: { value: '1545' } });
    drag(120, 260);
    expect(input.value).toBe('1546');
    expect(wheel.classList.contains('is-gliding')).toBe(false);
    fireEvent.change(input, { target: { value: '1545' } });
    drag(120, 125);
    expect(input.value).toBe('1546');
    expect(wheel.classList.contains('is-gliding')).toBe(true);
    const finish = requireTestValue(frames.pop(), 'animation frame');
    act(() => finish(performance.now() + 1000));
    expect(Number(input.value)).toBeGreaterThan(1546);
    expect(wheel.classList.contains('is-gliding')).toBe(false);
    expect(mocks.enqueue).not.toHaveBeenCalled();
  } finally {
    unmount();
    raf.mockRestore();
  }
});
