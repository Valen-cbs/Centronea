import { expect, it, vi } from 'vitest';
import { runLiveAssistantTurn, streamLiveConversation } from '../../src/services/live/liveConversation.js';
import { SessionTimerRegistry } from '../../src/services/live/sessionTimerRegistry.js';

function streamedResponse(chunks) {
  return { body: new ReadableStream({ start(controller) {
    for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
    controller.close();
  } }) };
}

it('streams a live turn and owns the assistant history append', async () => {
  const history = Object.freeze([{ role: 'user', content: 'Hola' }]);
  const streamChat = vi.fn().mockResolvedValue(streamedResponse(['Buen ', 'día']));
  const partials = [];
  const result = await streamLiveConversation({ history, streamChat, currentCarId: 'active-car',
    onChunk: (chunk, full) => partials.push([chunk, full]) });
  expect(result).toEqual({ text: 'Buen día', history: [
    { role: 'user', content: 'Hola' }, { role: 'assistant', content: 'Buen día' },
  ] });
  expect(partials).toEqual([['Buen ', 'Buen '], ['día', 'Buen día']]);
  expect(streamChat).toHaveBeenCalledWith(expect.objectContaining({
    messages: history, sessionId: 'live-voice-session', mode: 'live', currentCarId: 'active-car',
  }));
  expect(history).toHaveLength(1);
});

it('cancels live streaming without appending a partial assistant turn', async () => {
  const controller = new AbortController();
  const response = { body: new ReadableStream({ start(stream) {
    stream.enqueue(new TextEncoder().encode('Parcial'));
  } }) };
  const pending = streamLiveConversation({ history: [], signal: controller.signal,
    streamChat: vi.fn().mockResolvedValue(response), onChunk: () => controller.abort() });
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
});

it('runs only active session timers and releases every timer', () => {
  vi.useFakeTimers();
  let active = true;
  const callback = vi.fn();
  const timers = new SessionTimerRegistry(() => active);
  const cancelled = timers.schedule(callback, 10);
  timers.cancel(cancelled);
  timers.schedule(callback, 20);
  active = false;
  vi.advanceTimersByTime(20);
  expect(callback).not.toHaveBeenCalled();
  active = true;
  timers.schedule(callback, 20);
  timers.clear();
  vi.advanceTimersByTime(20);
  expect(callback).not.toHaveBeenCalled();
  vi.useRealTimers();
});

it('coordinates playback and returns to listening after a completed response', async () => {
  vi.useFakeTimers();
  const player = {
    startStream: vi.fn(), feedChunk: vi.fn(), finishStream: vi.fn(), stop: vi.fn(),
  };
  const states = [];
  const histories = [];
  const processing = [];
  const streamConversation = vi.fn().mockResolvedValue({
    text: 'Respuesta', history: [
      { role: 'user', content: 'Hola' }, { role: 'assistant', content: 'Respuesta' },
    ],
  });
  const pending = runLiveAssistantTurn({
    currentCarId: 'active-car',
    history: [], userText: 'Hola', signal: new AbortController().signal, player,
    isActive: () => true, canResume: () => true,
    schedule: (callback, delay) => setTimeout(callback, delay),
    streamConversation,
    onState: state => states.push(state), onText: vi.fn(),
    onHistory: history => histories.push(history),
    onProcessing: value => processing.push(value), onError: vi.fn(),
  });
  const options = player.startStream.mock.calls[0][0];
  options.onStart();
  options.onEnd();
  vi.advanceTimersByTime(120);
  expect(states).toEqual(['speaking', 'listening-requested']);
  expect(processing).toEqual([false]);
  await pending;
  expect(streamConversation).toHaveBeenCalledWith(expect.objectContaining({ currentCarId: 'active-car' }));
  expect(histories[0]).toEqual([{ role: 'user', content: 'Hola' }]);
  vi.useRealTimers();
});
