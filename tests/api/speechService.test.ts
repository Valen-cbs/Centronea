import { Readable } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({metadata:vi.fn(),stream:vi.fn(),close:vi.fn()}));
vi.mock('msedge-tts',()=>({MsEdgeTTS:class{setMetadata=mocks.metadata;toStream=mocks.stream;close=mocks.close;},OUTPUT_FORMAT:{}}));
import { synthesizeSpeech } from '../../api/_services/speechService.js';
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});
it('closes Edge resources after a completed response',async()=>{
  mocks.metadata.mockResolvedValue(undefined);mocks.stream.mockReturnValue({audioStream:Readable.from([Buffer.from('audio')])});
  const output=[];
  for await(const chunk of synthesizeSpeech({text:'Hola',voice:'es-AR-TomasNeural',rate:'+4%',signal:new AbortController().signal})) output.push(chunk);
  expect(Buffer.concat(output).toString()).toBe('audio');expect(mocks.close).toHaveBeenCalledOnce();
});
it('preserves all text during fallback, including text beyond 200 characters',async()=>{
  mocks.metadata.mockRejectedValue(new Error('offline'));
  const segments: (string | null)[] = [];
  vi.stubGlobal('fetch',vi.fn(async (url: string | URL) => {segments.push(new URL(url).searchParams.get('q'));return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};}));
  const text='Un vehículo disponible. '.repeat(25);
  for await(const chunk of synthesizeSpeech({text,voice:'es-AR-TomasNeural',rate:'+4%',signal:new AbortController().signal})) expect(chunk.length).toBe(1);
  expect(segments.join('')).toBe(text);expect(mocks.close).toHaveBeenCalledOnce();
});
