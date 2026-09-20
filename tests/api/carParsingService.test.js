import { beforeEach, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  generateText: vi.fn(),
  getExchangeRate: vi.fn(),
  models: vi.fn(),
}));

vi.mock('ai', () => ({ generateText: deps.generateText }));
vi.mock('../../api/_services/configService.js', () => ({ getExchangeRate: deps.getExchangeRate }));
vi.mock('../../api/_services/aiModelRegistry.js', () => ({ getCandidateModels: deps.models }));

import {
  parseCarInstruction,
  buildCarParsingPrompt,
  sanitizeParsedCarResult,
} from '../../api/_services/carParsingService.js';

beforeEach(() => {
  for (const mock of Object.values(deps)) mock.mockReset();
  deps.getExchangeRate.mockResolvedValue(1500);
  deps.models.mockReturnValue([{ name: 'gemini', model: {} }]);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it('uses exchange rate from configService when not provided in request', async () => {
  deps.generateText.mockResolvedValue({
    text: JSON.stringify({
      marca: 'Peugeot',
      modelo: '208',
      anio: 2022,
      kilometros: 35000,
      precio: 20000,
      precio_ars: 30000000,
      estado: 'Usado',
      descripcion: 'Excelente estado',
      respuestaAsistente: 'Listo Miguel',
    }),
  });

  const result = await parseCarInstruction({
    text: 'peugeot 208 año 2022 con 35000 km, vale 30 millones de pesos, ponelo en usd con la cotizacion actual',
    currentState: {},
  });

  expect(deps.getExchangeRate).toHaveBeenCalled();
  expect(result.precio).toBe(20000);
  expect(result.precio_ars).toBe(30000000);
  const prompt = deps.generateText.mock.calls[0][0].prompt;
  expect(prompt).toContain('1.500');
  expect(prompt).toContain('Reglas estrictas para PRECIOS Y MONEDAS');
});

it('resolves price duplication when AI model repeats the price in both fields', async () => {
  // El modelo comete el error de poner 30.000.000 en ambos campos
  deps.generateText.mockResolvedValue({
    text: JSON.stringify({
      marca: 'Peugeot',
      modelo: '208',
      anio: 2022,
      kilometros: 35000,
      precio: 30000000,
      precio_ars: 30000000,
      estado: 'Usado',
      descripcion: 'Excelente',
      respuestaAsistente: 'Listo',
    }),
  });

  const result = await parseCarInstruction({
    text: 'vale 30 millones de pesos, ponelo en usd con la cotizacion actual',
    currentState: {},
    rate: 1500,
  });

  // La salvaguarda aritmética detecta que >= 100000 es ARS y convierte USD a 20000
  expect(result.precio_ars).toBe(30000000);
  expect(result.precio).toBe(20000);
});

it('converts ARS to USD if user asks for USD/cotizacion and only precio_ars was extracted', async () => {
  deps.generateText.mockResolvedValue({
    text: JSON.stringify({
      marca: 'Toyota',
      modelo: 'Corolla',
      anio: 2023,
      kilometros: 10000,
      precio: null,
      precio_ars: 30000000,
      estado: 'Usado',
      descripcion: 'Impecable',
      respuestaAsistente: 'Listo',
    }),
  });

  const result = await parseCarInstruction({
    text: 'vale 30 millones de pesos, ponelo en usd con la cotizacion actual',
    currentState: {},
    rate: 1500,
  });

  expect(result.precio_ars).toBe(30000000);
  expect(result.precio).toBe(20000);
});

it('sanitizes markdown syntax from descripcion ensuring clean plain text', async () => {
  deps.generateText.mockResolvedValue({
    text: JSON.stringify({
      marca: 'Toyota',
      modelo: 'Corolla',
      anio: 2023,
      kilometros: 10000,
      precio: 20000,
      precio_ars: null,
      estado: 'Usado',
      descripcion: '**Excelente estado** general.\n- Motor **2.0** con [ficha oficial](https://toyota.com)',
      respuestaAsistente: 'Listo Miguel',
    }),
  });

  const result = await parseCarInstruction({
    text: 'toyota corolla 2023',
    currentState: {},
  });

  expect(result.descripcion).toBe('Excelente estado general.\n- Motor 2.0 con ficha oficial');
});

it('buildCarParsingPrompt genera la plantilla con el estado previo y la cotización formateada', () => {
  const prompt = buildCarParsingPrompt({
    text: 'Toyota Yaris 2022',
    currentState: { marca: 'Toyota' },
    effectiveRate: 1400,
  });

  expect(prompt).toContain('Toyota Yaris 2022');
  expect(prompt).toContain('1.400');
  expect(prompt).toContain('"marca": "Toyota"');
  expect(prompt).toContain('Reglas estrictas para PRECIOS Y MONEDAS');
});

it('sanitizeParsedCarResult normaliza campos y resuelve inconsistencias de conversión', () => {
  const rawJson = {
    marca: 'Ford',
    modelo: 'Ranger',
    anio: 2023,
    kilometros: 15000,
    precio: 45000000,
    precio_ars: 45000000,
    estado: 'Usado',
    descripcion: '**Impecable** con [enlace](http://...)',
    respuestaAsistente: 'Listo',
  };

  const sanitized = sanitizeParsedCarResult(rawJson, 1500, 'en pesos con conversion a dolares');
  expect(sanitized.precio_ars).toBe(45000000);
  expect(sanitized.precio).toBe(30000);
  expect(sanitized.descripcion).toBe('Impecable con enlace');
});

