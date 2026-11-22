import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { expect, it, vi } from 'vitest';
import { createResponseStream } from '../../api/_lib/responseStream.js';

function response(writable = true) {
  const res = new ServerResponse(new IncomingMessage(new Socket()));
  const write = vi.spyOn(res, 'write').mockReturnValue(writable);
  return { res, write };
}

it('writes text and binary chunks unchanged', async () => {
  const { res, write } = response();
  const stream = createResponseStream(res, 10000);
  const bytes = Buffer.from([0, 255]);
  try {
    await stream.write('vehículo');
    await stream.write(bytes);
    expect(write.mock.calls).toEqual([['vehículo'], [bytes]]);
  } finally { stream.dispose(); }
  expect(res.listenerCount('close')).toBe(0);
});

it('waits for drain before accepting the next chunk', async () => {
  const { res } = response(false);
  const stream = createResponseStream(res, 10000);
  let completed = false;
  const pending = stream.write('first').then(() => { completed = true; });
  await Promise.resolve();
  expect(completed).toBe(false);
  res.emit('drain');
  await pending;
  expect(completed).toBe(true);
  stream.dispose();
});

it('cancels a blocked write on disconnect and releases drain listeners', async () => {
  const { res } = response(false);
  const stream = createResponseStream(res, 10000);
  const pending = stream.write('first');
  res.emit('close');
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(stream.disconnected).toBe(true);
  expect(res.listenerCount('drain')).toBe(0);
  await expect(stream.write('second')).rejects.toMatchObject({ name: 'AbortError' });
  expect(res.write).toHaveBeenCalledTimes(1);
  stream.dispose();
});

it('does not classify a normally completed response as a disconnect', () => {
  const { res } = response();
  const stream = createResponseStream(res, 10000);
  res.end();
  res.emit('close');
  expect(stream.disconnected).toBe(false);
  stream.dispose();
  stream.dispose();
  expect(res.listenerCount('close')).toBe(0);
});
