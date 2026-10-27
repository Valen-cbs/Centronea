/** @vitest-environment happy-dom */
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RateConfigModal from '../../src/components/admin/RateConfigModal.jsx';
const mocks = vi.hoisted(() => ({ put: vi.fn(), update: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('../../src/contexts/ConfigContext.jsx', () => ({ useConfig: () => ({ usdToArsRate: 1545, updateUsdToArsRate: mocks.update }) }));
vi.mock('../../src/contexts/ToastContext.jsx', () => ({ useToast: () => ({ success: mocks.success, error: mocks.error }) }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { put: mocks.put } }));
beforeEach(() => vi.clearAllMocks());
it('evita guardar valores vacíos o sin cambios y guarda la nueva cotización', async () => {
  const close = vi.fn();
  mocks.put.mockResolvedValue({ version: '300' });
  render(<RateConfigModal onClose={close} />);
  const save = screen.getByRole('button', { name: 'Guardar' });
  const input = screen.getByRole('spinbutton', { name: /Nueva cotización/ });
  expect(save.disabled).toBe(true);
  fireEvent.change(input, { target: { value: '' } });
  expect(save.disabled).toBe(true);
  fireEvent.change(input, { target: { value: '1600' } });
  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mocks.put).toHaveBeenCalledWith('/api/config', { clave: 'usd_to_ars_rate', valor: '1600' });
  expect(mocks.update).toHaveBeenCalledWith('1600', '300');
});
it('conserva el valor escrito si falla el guardado', async () => {
  const close = vi.fn();
  mocks.put.mockRejectedValue(new Error('falló'));
  render(<RateConfigModal onClose={close} />);
  const input = screen.getByRole('spinbutton', { name: /Nueva cotización/ });
  fireEvent.change(input, { target: { value: '1600' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(mocks.error).toHaveBeenCalled());
  expect(input.value).toBe('1600');
  expect(close).not.toHaveBeenCalled();
});

it('ajusta con arrastre vertical, botones y teclado sin guardar automáticamente', () => {
  render(<RateConfigModal onClose={vi.fn()} />);
  const input = screen.getByRole('spinbutton', { name: 'Nueva cotización' });
  const field = input.closest('.rate-config-field');
  fireEvent.pointerDown(field, { pointerId: 1, clientY: 200, button: 0 });
  fireEvent.pointerMove(field, { pointerId: 1, clientY: 164 });
  fireEvent.pointerUp(field, { pointerId: 1 });
  expect(input.value).toBe('1548');
  fireEvent.click(screen.getByRole('button', { name: 'Disminuir cotización' }));
  expect(input.value).toBe('1547');
  fireEvent.keyDown(input, { key: 'ArrowUp' });
  expect(input.value).toBe('1548');
  fireEvent.change(input, { target: { value: '1' } });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(input.value).toBe('1');
  expect(mocks.put).not.toHaveBeenCalled();
});
