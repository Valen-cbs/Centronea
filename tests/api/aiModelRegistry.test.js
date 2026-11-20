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
  policy.profiles.powerful = { provider: 'google', id: 'gemini-3.8-flash' };
  policy.profiles.visionBackup = policy.profiles.powerful;
  policy.routes.voiceParse = ['powerful', 'visionBackup'];
  const selected = await getCandidateModels({ purpose: 'voiceParse', policy });
  expect(selected.map(model => model.name)).toEqual(['google:gemini-3.8-flash']);
  expect(selected[0].providerOptions.google.thinkingConfig.thinkingLevel).toBe('low');
  expect((await getCandidateModels({ purpose: 'parse', policy }))[0].name).toBe('google:gemini-3.5-flash-lite');
});

it('returns only configured providers and rejects incomplete or duplicate assignments', async () => {
  vi.stubEnv('GROQ_API_KEY', '');
  expect((await getCandidateModels()).every(model => model.name.startsWith('google:'))).toBe(true);
  const broken = structuredClone(defaultAiPolicy);
  delete broken.routes.vision;
  expect(aiPolicySchema.safeParse(broken).success).toBe(false);
  broken.routes.vision = ['medium', 'medium'];
  expect(aiPolicySchema.safeParse(broken).success).toBe(false);
});

it('paginates Gemini discovery and exposes only known capabilities with no key in the URL', async () => {
  const fetch = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ models: [
    { name: 'models/gemini-3.5-transcribe', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.8-flash-tts', supportedGenerationMethods: ['generateContent'] },
  ], nextPageToken: 'next' }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ models: [
    { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
  ] }) });
  vi.stubGlobal('fetch', fetch);
  const catalog = await listProviderModels('google', true);
  expect(catalog.models.map(({ id, capabilities }) => [id, capabilities])).toEqual([
    ['gemini-3.5-transcribe', ['audio']], ['gemini-3.8-flash', ['stream', 'json', 'image', 'audio']],
  ]);
  expect(fetch.mock.calls[1][0].searchParams.get('pageToken')).toBe('next');
  expect(fetch.mock.calls[0][0].searchParams.has('key')).toBe(false);
});
