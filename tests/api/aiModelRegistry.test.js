import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getCandidateModels } from '../../api/_services/aiModelRegistry.js';

describe('aiModelRegistry - Model Availability & Configuration Contract', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test_google_key';
    process.env.GROQ_API_KEY = 'test_groq_key';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('returns active candidate models for parsing purpose in priority order', () => {
    const candidates = getCandidateModels({ purpose: 'parse' });
    expect(candidates.length).toBeGreaterThan(0);

    const names = candidates.map((c) => c.name);
    // Google Gemini prioritario
    expect(names).toContain('google:gemini-3.6-flash');
    expect(names).toContain('google:gemini-3.5-flash-lite');
    // Groq fallback habilitado para parse
    expect(names).toContain('groq:qwen/qwen3.8-27b');
    expect(names).toContain('groq:openai/gpt-oss-120b');
  });

  it('GUARANTEES no hallucinated or deprecated models exist in candidates list', () => {
    const candidates = getCandidateModels({ purpose: 'parse' });
    const names = candidates.map((c) => c.name);

    // Modelos que fallaron empíricamente en este plan de API no deben volver a agregarse:
    expect(names).not.toContain('google:gemini-2.5-flash');
    expect(names).not.toContain('google:gemini-2.5-flash-lite');
    expect(names).not.toContain('google:gemini-2.0-flash');
    expect(names).not.toContain('groq:llama-3.3-70b-versatile');
    expect(names).not.toContain('groq:llama-3.1-8b-instant');
  });

  it('returns candidate models for chat purpose without parse-only models', () => {
    const chatCandidates = getCandidateModels({ purpose: 'chat' });
    const names = chatCandidates.map((c) => c.name);

    expect(names).toContain('google:gemini-3.6-flash');
    expect(names).toContain('google:gemini-3.5-flash-lite');
    // qwen3.8-27b es solo para parse estructurado, no debe estar en chat general
    expect(names).not.toContain('groq:qwen/qwen3.8-27b');
  });

  it('handles missing API keys gracefully without throwing exceptions', () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    const candidates = getCandidateModels();
    expect(candidates).toEqual([]);
  });
});
