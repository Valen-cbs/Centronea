/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useChatScroll } from '../../src/hooks/useChatScroll.js';

it('ancla únicamente los turnos nuevos y recupera la posición de lectura al reabrir', () => {
  const { result, rerender } = renderHook(
    ({ open, id }: { open: boolean; id?: string }) => useChatScroll(open, id),
    { initialProps: { open: false, id: undefined as string | undefined } },
  );
  const container = document.createElement('div');
  const turn = document.createElement('div');
  const styles = vi.spyOn(window, 'getComputedStyle').mockReturnValue(container.style);
  container.style.paddingTop = '16px';
  Object.defineProperty(turn, 'offsetTop', { value: 416, configurable: true });
  result.current.messagesContainerRef.current = container;
  result.current.latestTurnRef.current = turn;

  rerender({ open: true, id: 'first' });
  expect(container.scrollTop).toBe(400);

  container.scrollTop = 535;
  rerender({ open: true, id: 'first' });
  expect(container.scrollTop).toBe(535);
  rerender({ open: false, id: 'first' });
  container.scrollTop = 0;
  rerender({ open: true, id: 'first' });
  expect(container.scrollTop).toBe(535);

  Object.defineProperty(turn, 'offsetTop', { value: 916 });
  rerender({ open: true, id: 'second' });
  expect(container.scrollTop).toBe(900);

  result.current.latestTurnRef.current = null;
  rerender({ open: true, id: undefined });
  expect(container.scrollTop).toBe(0);
  styles.mockRestore();
});
