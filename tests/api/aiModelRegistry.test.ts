import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getCandidateModels, listProviderModels } from '../../api/_services/aiModelRegistry.js';
import { aiPolicySchema, defaultAiPolicy } from '../../shared/aiPolicy.js';

beforeEach(() => {
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-google-key');
  vi.stubEnv('GROQ_API_KEY', 'test-groq-key');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('retains the initial candidate order and ignores older model environment settings', async () => {
  vi.stubEnv('GEMINI_CHAT_MODEL', 'old-variable');
  expect((await getCandidateModels()).map(model => model.name)).toEqual([
    'groq:openai/gpt-oss-120b', 'google:gemini-3.5-flash-lite', 'google:gemini-3.6-flash',
  ]);
  expect((await getCandidateModels({ purpose: 'parse' })).map(model => model.name)).toEqual([
    'google:gemini-3.5-flash-lite', 'google:gemini-3.6-flash', 'groq:qwen/qwen3.8-27b', 'groq:openai/gpt-oss-120b',
  ]);
});

it('selects the assigned profile independently per use case and deduplicates models', async () => {
  const policy = structuredClone(defaultAiPolicy);
  policy.profiles.powerful = { provider: 'google', id: 'gemini-2.5-pro' };
  policy.profiles.visionBackup = policy.profiles.powerful;
  policy.routes.voiceParse = ['powerful', 'visionBackup'];
  const selected = await getCandidateModels({ purpose: 'voiceParse', policy });
  expect(selected.map(model => model.name)).toEqual(['google:gemini-2.5-pro']);
  expect((await getCandidateModels({ purpose: 'parse', policy }))[0].name).toBe('google:gemini-3.5-flash-lite');
});

it('returns only configured providers and rejects incomplete or duplicate assignments', async () => {
  vi.stubEnv('GROQ_API_KEY', '');
  expect((await getCandidateModels()).every(model => model.name.startsWith('google:'))).toBe(true);
  const { vision: _vision, ...incompleteRoutes } = defaultAiPolicy.routes;
  expect(aiPolicySchema.safeParse({ ...defaultAiPolicy, routes: incompleteRoutes }).success).toBe(false);
  expect(aiPolicySchema.safeParse({
    ...defaultAiPolicy,
    routes: { ...incompleteRoutes, vision: ['medium', 'medium'] },
  }).success).toBe(false);
});

it('paginates Gemini discovery and exposes only known capabilities with no key in the URL', async () => {
  const fetch = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ models: [
    { name: 'models/gemini-3.5-transcribe', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.8-flash-tts', supportedGenerationMethods: ['generateContent'] },
  ], nextPageToken: 'next' }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ models: [
    { name: 'models/gemini-4-argon', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.7-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] },
  ] }) });
  vi.stubGlobal('fetch', fetch);
  const catalog = await listProviderModels('google', true);
  expect(catalog.models.map(({ id, capabilities }) => [id, capabilities])).toEqual([
    ['gemini-3.5-transcribe', ['audio']], ['gemini-2.5-pro', ['stream', 'json', 'image', 'audio']],
  ]);
  expect(fetch.mock.calls[1][0].searchParams.get('pageToken')).toBe('next');
  expect(fetch.mock.calls[0][0].searchParams.has('key')).toBe(false);
  expect(fetch.mock.calls[0][1]).toMatchObject({ cache: 'no-store', headers: { 'x-goog-api-key': 'test-google-key' } });
  fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ models: [
    { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
  ] }) });
  expect((await listProviderModels('google', true)).models.map(model => model.id)).toEqual(['gemini-3.5-flash-lite']);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('shares concurrent Groq discovery, keeps the last list on failure and recovers on retry', async () => {
  const response = (id: string) => ({ ok: true, json: async () => ({ data: [{ id }] }) });
  const fetch = vi.fn().mockResolvedValueOnce(response('whisper-large-v3'))
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(response('whisper-large-v3-turbo'));
  vi.stubGlobal('fetch', fetch);
  const [first, concurrent] = await Promise.all([listProviderModels('groq', true), listProviderModels('groq', true)]);
  expect(concurrent).toEqual(first);
  expect(await listProviderModels('groq')).toEqual(first);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(await listProviderModels('groq', true)).toEqual({ ...first, unavailable: true });
  expect((await listProviderModels('groq')).models.map(model => model.id)).toEqual(['whisper-large-v3-turbo']);
  expect(fetch).toHaveBeenCalledTimes(3);
});
