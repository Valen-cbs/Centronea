import { requireTestValue } from '../helpers/requireTestValue.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebSpeechTranscriptionStrategy } from '../../src/services/audio/transcriptionService.js';

describe('WebSpeechTranscriptionStrategy - Acumulación continua de voz en tiempo real', () => {
  const createdInstances: MockSpeechRecognition[] = [];
  const latestRecognition = () => requireTestValue(createdInstances.at(-1), 'active recognition instance');

  class MockSpeechRecognition implements BrowserSpeechRecognition {
    lang = '';
    continuous = false;
    interimResults = false;
    maxAlternatives = 0;
    start = vi.fn();
    stop = vi.fn();
    abort = vi.fn();
    onstart: BrowserSpeechRecognition['onstart'] = null;
    onaudiostart: BrowserSpeechRecognition['onaudiostart'] = null;
    onspeechstart: BrowserSpeechRecognition['onspeechstart'] = null;
    onspeechend: BrowserSpeechRecognition['onspeechend'] = null;
    onend: BrowserSpeechRecognition['onend'] = null;
    onresult: BrowserSpeechRecognition['onresult'] = null;
    onerror: BrowserSpeechRecognition['onerror'] = null;

    constructor() { createdInstances.push(this); }
  }

  beforeEach(() => {
    createdInstances.length = 0;

    // Mock global window
    vi.stubGlobal('window', {
      SpeechRecognition: MockSpeechRecognition,
      webkitSpeechRecognition: MockSpeechRecognition,
    });
    vi.stubGlobal('navigator', { language: 'es-AR' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detecta soporte cuando SpeechRecognition o webkitSpeechRecognition están disponibles', () => {
    expect(WebSpeechTranscriptionStrategy.isSupported()).toBe(true);
  });

  it('inicia recognition con configuración en español y continuous/interimResults activos', () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    const onTranscript = vi.fn();
    const onError = vi.fn();

    strategy.startListening({ onTranscript, onError });

    expect(createdInstances.length).toBe(1);
    expect(latestRecognition().start).toHaveBeenCalled();
    expect(latestRecognition().continuous).toBe(true);
    expect(latestRecognition().interimResults).toBe(true);
    expect(latestRecognition().lang).toBe('es-AR');
  });

  it('emite texto en tiempo real con palabras finales e interim', () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    const onTranscript = vi.fn();

    strategy.startListening({ onTranscript });

    // Simular evento onresult con resultado interim
    requireTestValue(latestRecognition().onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: false, 0: { transcript: 'Toyota Coro' } },
      ],
    });

    expect(onTranscript).toHaveBeenCalledWith('Toyota Coro', {
      isFinal: false,
      finalTranscript: '',
      interimTranscript: 'Toyota Coro',
    });

    // Simular que se consolida como final
    requireTestValue(latestRecognition().onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: true, 0: { transcript: 'Toyota Corolla' } },
      ],
    });

    expect(onTranscript).toHaveBeenCalledWith('Toyota Corolla', {
      isFinal: true,
      finalTranscript: 'Toyota Corolla',
      interimTranscript: '',
    });
  });

  it('preserva la transcripción acumulada entre ciclos onend de Chrome sin perder texto previo', async () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    const onTranscript = vi.fn();

    strategy.startListening({ onTranscript });

    // Frase 1 consolidada
    const firstInstance = latestRecognition();
    requireTestValue(firstInstance.onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: true, 0: { transcript: 'Toyota Corolla' } },
      ],
    });

    // Simular que el navegador dispara onend por un micro-silencio
    requireTestValue(firstInstance.onend, 'recognition onend')();
    await new Promise(resolve => setTimeout(resolve, 300));

    // Se debió crear e iniciar la segunda instancia
    expect(createdInstances.length).toBe(2);
    const secondInstance = createdInstances[1];

    // Nueva frase en la segunda sesión de reconocimiento
    requireTestValue(secondInstance.onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: false, 0: { transcript: 'año 2021' } },
      ],
    });

    // Debe contener TANTO la frase previa ("Toyota Corolla") COMO la nueva ("año 2021")
    expect(onTranscript).toHaveBeenLastCalledWith('Toyota Corolla año 2021', {
      isFinal: false,
      finalTranscript: 'Toyota Corolla',
      interimTranscript: 'año 2021',
    });
  });

  it('elimina duplicados cuando Android emite resultados acumulativos progresivos en el mismo evento', () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    const onTranscript = vi.fn();

    strategy.startListening({ onTranscript });

    // En Android Chrome, event.results acumula frases progresivas como isFinal: true
    requireTestValue(latestRecognition().onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: true, 0: { transcript: 'Qué' } },
        { length: 1, isFinal: true, 0: { transcript: 'Qué me' } },
        { length: 1, isFinal: true, 0: { transcript: 'Qué me recomendás' } },
      ],
    });

    expect(onTranscript).toHaveBeenLastCalledWith('Qué me recomendás', {
      isFinal: true,
      finalTranscript: 'Qué me recomendás',
      interimTranscript: '',
    });
  });

  it('colapsa palabras idénticas consecutivas producidas por tartamudeo o eco fonético', () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    const onTranscript = vi.fn();

    strategy.startListening({ onTranscript });

    requireTestValue(latestRecognition().onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: true, 0: { transcript: 'Qué Qué me me recomendás recomendás' } },
      ],
    });

    expect(onTranscript).toHaveBeenLastCalledWith('Qué me recomendás', {
      isFinal: true,
      finalTranscript: 'Qué me recomendás',
      interimTranscript: '',
    });
  });

  it('colapsa frases idénticas contiguas producidas por repetición del motor', () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    const onTranscript = vi.fn();

    strategy.startListening({ onTranscript });

    requireTestValue(latestRecognition().onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: true, 0: { transcript: '¿Qué me recomendás? ¿Qué me recomendás?' } },
      ],
    });

    expect(onTranscript).toHaveBeenLastCalledWith('¿Qué me recomendás?', {
      isFinal: true,
      finalTranscript: '¿Qué me recomendás?',
      interimTranscript: '',
    });
  });

  it('evita duplicación cuando el resultado interim incluye el texto final consolidado', () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    const onTranscript = vi.fn();

    strategy.startListening({ onTranscript });

    // final: "Toyota Corolla", interim: "Toyota Corolla año 2022"
    requireTestValue(latestRecognition().onresult, 'recognition onresult')({
      results: [
        { length: 1, isFinal: true, 0: { transcript: 'Toyota Corolla' } },
        { length: 1, isFinal: false, 0: { transcript: 'Toyota Corolla año 2022' } },
      ],
    });

    expect(onTranscript).toHaveBeenLastCalledWith('Toyota Corolla año 2022', {
      isFinal: false,
      finalTranscript: 'Toyota Corolla',
      interimTranscript: 'Toyota Corolla año 2022',
    });
  });

  it('stopListening detiene la instancia y resetea estado y listeners', () => {
    const strategy = new WebSpeechTranscriptionStrategy();
    strategy.startListening({ onTranscript: vi.fn() });

    const currentInstance = latestRecognition();
    strategy.stopListening();

    expect(currentInstance.stop).toHaveBeenCalled();
    expect(currentInstance.onresult).toBeNull();
    expect(strategy.isListeningActive).toBe(false);
  });
});
