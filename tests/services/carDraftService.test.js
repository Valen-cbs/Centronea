import { beforeEach, expect, it, vi } from 'vitest';
const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { post } }));
import { requestCarDraft } from '../../src/services/carDraftService.js';

beforeEach(() => { post.mockReset(); });

it.each([
  [{ precio_ars: 10001 }, 1500, { precio_ars: 10001, precio: 7 }],
  [{ precio: 12.5 }, 1500, { precio: 12.5, precio_ars: 18750 }],
  [{ precio: 10, precio_ars: 20000 }, 1500, { precio: 10, precio_ars: 20000 }],
  [{ precio: 30000000, precio_ars: 30000000 }, 1500, { precio_ars: 30000000, precio: 20000 }],
  [{ precio: 10 }, null, { precio: 10 }],
  [{ precio: 10 }, 0, { precio: 10 }],
  [{ precio: 10 }, '1500', { precio: 10 }],
])('preserves assisted price conversion (%j, rate=%s)', async (result, rate, expected) => {
  post.mockResolvedValue({ result: Object.freeze(result) });
  const draft = await requestCarDraft({ text: '  un auto  ', currentState: {}, rate });
  expect(draft.changes).toEqual(expected);
  expect(post).toHaveBeenCalledWith('/api/parse-car', {
    text: 'un auto',
    currentState: {},
    ...(rate && Number.isFinite(rate) && rate > 0 ? { rate } : {}),
  });
});

it('returns only supplied changes, preserves zero mileage and keeps the assistant message separate', async () => {
  post.mockResolvedValue({ result: { marca: '', modelo: null, anio: undefined,
    kilometros: 0, descripcion: 'Motor 2.0', respuestaAsistente: 'Listo' } });
  const currentState = Object.freeze({ marca: 'Ford', modelo: 'Focus' });
  expect(await requestCarDraft({ text: 'motor 2.0', currentState })).toEqual({
    changes: { kilometros: 0, descripcion: 'Motor 2.0' }, assistantMessage: 'Listo',
  });
  expect(currentState).toEqual({ marca: 'Ford', modelo: 'Focus' });
});

it('propagates a failed request so the view keeps its existing draft', async () => {
  post.mockRejectedValue(new Error('offline'));
  await expect(requestCarDraft({ text: 'Ford', currentState: {} })).rejects.toThrow('offline');
});
