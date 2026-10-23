import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getCandidateModels } from '../../api/_services/aiModelRegistry.js';

describe('aiModelRegistry - Model Availability & Configuration Contract', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test_google_key';
    process.env.GROQ_API_KEY = 'test_groq_key';
    for (const key of ['GEMINI_CHAT_MODEL', 'GEMINI_FALLBACK_MODEL', 'GROQ_CHAT_MODEL', 'GROQ_PARSE_MODEL', 'GEMINI_CHAT_THINKING_LEVEL', 'GEMINI_PARSE_THINKING_LEVEL']) delete process.env[key];
    delete process.env.GEMINI_PARSE_MODEL;
    delete process.env.GEMINI_PARSE_FALLBACK_MODEL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('returns active candidate models for parsing purpose in priority order (Gemini first, Groq fallback)', () => {
    const candidates = getCandidateModels({ purpose: 'parse' });
    expect(candidates.length).toBeGreaterThan(0);

    const names = candidates.map((c) => c.name);
    // Google Gemini prioritario en parseo de vehículos
    expect(names[0]).toBe('google:gemini-3.5-flash-lite');
    expect(names[1]).toBe('google:gemini-3.6-flash');
    // Groq fallback habilitado para parse al final
    expect(names[2]).toBe('groq:qwen/qwen3.8-27b');
    expect(names[3]).toBe('groq:openai/gpt-oss-120b');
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

  it('prioritizes Groq for regular chat purpose with Gemini as fallback, excluding parse models', () => {
    const chatCandidates = getCandidateModels({ purpose: 'chat', isLive: false });
    const names = chatCandidates.map((c) => c.name);

    // Groq prioritario en chat general (ultra-rápido LPU)
    expect(names[0]).toBe('groq:openai/gpt-oss-120b');
    // Gemini como fallback de respaldo
    expect(names[1]).toBe('google:gemini-3.5-flash-lite');
    expect(names[2]).toBe('google:gemini-3.6-flash');
    // qwen3.8-27b es solo para parse estructurado, no debe estar en chat general
    expect(names).not.toContain('groq:qwen/qwen3.8-27b');
  });

  it('prioritizes Gemini for live voice session with Groq as fallback', () => {
    const liveCandidates = getCandidateModels({ purpose: 'chat', isLive: true });
    const names = liveCandidates.map((c) => c.name);

    // Gemini prioritario en llamadas Live por prosodia rioplatense
    expect(names[0]).toBe('google:gemini-3.5-flash-lite');
    expect(names[1]).toBe('google:gemini-3.6-flash');
    // Groq como fallback de respaldo
    expect(names[2]).toBe('groq:openai/gpt-oss-120b');
  });

  it('handles missing API keys gracefully without throwing exceptions', () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    const candidates = getCandidateModels();
    expect(candidates).toEqual([]);
  });

  it('allows parse-specific Gemini models without changing chat model defaults', () => {
    process.env.GEMINI_PARSE_MODEL = 'gemini-parse-primary';
    process.env.GEMINI_PARSE_FALLBACK_MODEL = 'gemini-parse-fallback';

    const parseNames = getCandidateModels({ purpose: 'parse' }).map(candidate => candidate.name);
    const chatNames = getCandidateModels({ purpose: 'chat' }).map(candidate => candidate.name);

    expect(parseNames.slice(0, 2)).toEqual([
      'google:gemini-parse-primary',
      'google:gemini-parse-fallback',
    ]);
    expect(chatNames.slice(0, 2)).toEqual([
      'groq:openai/gpt-oss-120b',
      'google:gemini-3.5-flash-lite',
    ]);
  });

  it('deduplica modelos repetidos y limpia espacios en la configuración', () => {
    process.env.GEMINI_PARSE_MODEL = ' gemini-3.5-flash-lite ';
    process.env.GEMINI_PARSE_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
    process.env.GROQ_PARSE_MODEL = 'openai/gpt-oss-120b';
    const candidates = getCandidateModels({ purpose: 'parse' });
    expect(candidates.map(c => c.name)).toEqual(['google:gemini-3.5-flash-lite', 'groq:openai/gpt-oss-120b']);
  });

  it('configura razonamiento mínimo compatible y permite ajustarlo por entorno', () => {
    const defaults = getCandidateModels({ purpose: 'parse' });
    expect(defaults[0].providerOptions.google.thinkingConfig.thinkingLevel).toBe('minimal');
    process.env.GEMINI_PARSE_MODEL = 'gemini-3.8-flash';
    process.env.GEMINI_PARSE_THINKING_LEVEL = 'minimal';
    expect(getCandidateModels({ purpose: 'parse' })[0].providerOptions.google.thinkingConfig.thinkingLevel).toBe('low');
    process.env.GEMINI_PARSE_THINKING_LEVEL = 'medium';
    expect(getCandidateModels({ purpose: 'parse' })[0].providerOptions.google.thinkingConfig.thinkingLevel).toBe('medium');
  });
});
