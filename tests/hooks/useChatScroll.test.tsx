/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useChatScroll } from '../../src/hooks/useChatScroll.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it.each([
  [[{ id: 'init-1', role: 'assistant', content: 'Hola' }], 0],
  [[{ id: 'init-1', role: 'assistant', content: 'Hola' }, { id: '2', role: 'user', content: 'Consulta' }], 1000],
])('al reabrir muestra la posición adecuada para la conversación', (messages, expectedTop) => {
  const { result, rerender } = renderHook(({ isOpen }) => useChatScroll({ isOpen, messages, isLoading: false }), {
    initialProps: { isOpen: false },
  });
  const container = document.createElement('div');
  Object.defineProperty(container, 'scrollHeight', { value: 1000 });
  container.scrollTo = vi.fn();
  container.scrollTop = 200;
  result.current.messagesContainerRef.current = container;

  rerender({ isOpen: true });
  act(() => vi.advanceTimersByTime(50));
  expect(container.scrollTop).toBe(expectedTop);
});
