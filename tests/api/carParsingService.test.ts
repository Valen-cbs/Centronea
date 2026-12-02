import { beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({
  generateText: vi.fn(),
  getExchangeRate: vi.fn(),
  models: vi.fn(),
}));

vi.mock('ai', () => ({ generateText: deps.generateText, Output: { json: () => ({ type: 'json' }) } }));
vi.mock('../../api/_services/configService.js', () => ({ getExchangeRate: deps.getExchangeRate }));
vi.mock('../../api/_services/aiModelRegistry.js', () => ({ getCandidateModels: deps.models }));

import {
  parseCarInstruction,
  buildCarParsingPrompt,
  sanitizeParsedCarResult,
  hasDescriptionIntent,
  hasPriceIntent,
} from '../../api/_services/carParsingService.js';
import { requestedCarFields } from '../../shared/carDraftPolicy.js';

beforeEach(() => {
  for (const mock of Object.values(deps)) mock.mockReset();
  deps.getExchangeRate.mockResolvedValue(1500);
  deps.models.mockReturnValue([{ name: 'gemini', model: {} }]);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it('does not wait for a database exchange rate to change a non-price field', async () => {
  deps.getExchangeRate.mockReturnValue(new Promise(() => {}));
  deps.generateText.mockResolvedValue({ text: '{"color":"Gris","respuestaAsistente":"Listo."}' });

  const result = await parseCarInstruction({ text: 'Cambiá el color a gris', currentState: { precio: 12300 } });
  expect(result).toMatchObject({ color: 'Gris', precio: 12300 });
  expect(deps.getExchangeRate).not.toHaveBeenCalled();
  expect(deps.generateText.mock.calls[0][0].prompt).not.toContain('1 USD =');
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

it('conserva todos los datos de una carga nueva aunque la instrucción incluya “no agregues”', () => {
  const proposal = { marca: 'Toyota', modelo: 'Corolla XEI', anio: 2022, estado: 'Usado',
    kilometros: 40000, precio: 23000, descripcion: 'Toyota Corolla XEI 2022 usado.', respuestaAsistente: 'Listo.' };
  const states: Record<string, string | number | null>[] = [{}, { estado: 'Nuevo', anio: 2026 }];
  for (const currentState of states) {
    const result = sanitizeParsedCarResult(proposal, 1500,
      'Cargá un Toyota Corolla XEI 2022 usado, 40000 km, a 23 mil dólares. No agregues equipamiento.', currentState);
    expect(result.marca).toBe('Toyota');
    expect(result.anio).toBe(2022);
    expect(result.precio).toBe(23000);
    expect(result.kilometros).toBe(40000);
    expect(result.estado).toBe('Usado');
  }
});

it('omite ejemplos extensos al editar un campo y mantiene los guardrails comerciales en nuevas fichas', () => {
  const edit = buildCarParsingPrompt({ text: 'Cambiá el precio a 25000 USD', currentState: { descripcion: 'Ficha existente' } });
  const create = buildCarParsingPrompt({ text: 'Toyota Corolla 2022' });
  expect(edit).not.toContain('Ejemplo de formato ideal');
  expect(create).toContain('NUNCA afirmes documentación al día');
  expect(edit.length).toBeLessThan(create.length);
});

it('descarta JSON truncado y usa el respaldo sin aplicar una ficha incompleta', async () => {
  deps.models.mockReturnValue([{ name: 'primary', model: {} }, { name: 'fallback', model: {} }]);
  deps.generateText.mockResolvedValueOnce({ text: '{"precio":25000,"respuestaAsistente":"Listo"}', finishReason: 'length' })
    .mockResolvedValueOnce({ text: '{"precio":25000,"respuestaAsistente":"Listo"}', finishReason: 'stop' });
  const result = await parseCarInstruction({ text: 'Precio 25000 USD', rate: 1500 });
  expect(deps.generateText).toHaveBeenCalledTimes(2);
  expect(result.precio).toBe(25000);
});

it('no intenta otro modelo si se cancela mientras el proveedor responde', async () => {
  const controller = new AbortController();
  deps.models.mockReturnValue([{ name: 'primary', model: {} }, { name: 'fallback', model: {} }]);
  deps.generateText.mockImplementationOnce(async () => { controller.abort(); throw controller.signal.reason; });
  await expect(parseCarInstruction({ text: 'Toyota Corolla', rate: 1500 }, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(deps.generateText).toHaveBeenCalledTimes(1);
});

it('buildCarParsingPrompt genera la plantilla con el estado previo y la cotización formateada', () => {
  const prompt = buildCarParsingPrompt({
    text: 'Toyota Yaris 2022',
    currentState: { marca: 'Toyota' },
    effectiveRate: 1400,
  });

  expect(prompt).toContain('Toyota Yaris 2022');
  expect(prompt).toContain('1.400');
  expect(prompt).toContain('"marca":"Toyota"');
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

describe('hasDescriptionIntent', () => {
  it('retorna false para modificaciones de precio, año, km o estado', () => {
    expect(hasDescriptionIntent('cámbiame el precio a 20.000')).toBe(false);
    expect(hasDescriptionIntent('aumentame el precio a 25 mil dólares')).toBe(false);
    expect(hasDescriptionIntent('subile 2 millones al precio')).toBe(false);
    expect(hasDescriptionIntent('bajale 500 dólares')).toBe(false);
    expect(hasDescriptionIntent('tiene 45000 km')).toBe(false);
    expect(hasDescriptionIntent('es año 2022')).toBe(false);
    expect(hasDescriptionIntent('cambiá el estado a nuevo')).toBe(false);
    expect(hasDescriptionIntent('ponelo en 18000 usd')).toBe(false);
  });

  it('retorna true cuando el usuario pide explícitamente modificar la descripción o porque no le gustó', () => {
    expect(hasDescriptionIntent('no me gustó la descripción')).toBe(true);
    expect(hasDescriptionIntent('cambiame la descripción')).toBe(true);
    expect(hasDescriptionIntent('modificá la descripción')).toBe(true);
    expect(hasDescriptionIntent('reescribí la descripción')).toBe(true);
    expect(hasDescriptionIntent('rehacé el texto de la ficha')).toBe(true);
  });

  it('retorna true cuando el usuario dice que es bastante poca o pide agregar más cosas', () => {
    expect(hasDescriptionIntent('la descripción es bastante poca')).toBe(true);
    expect(hasDescriptionIntent('es muy poca la descripción, poné más datos')).toBe(true);
    expect(hasDescriptionIntent('está muy corta, agregale más cosas')).toBe(true);
    expect(hasDescriptionIntent('agregale que tiene techo solar')).toBe(true);
    expect(hasDescriptionIntent('sumale también llantas de 18 pulgadas')).toBe(true);
    expect(hasDescriptionIntent('incorporale además cámara 360')).toBe(true);
    expect(hasDescriptionIntent('agregale más equipamiento')).toBe(true);
  });

  it('no confunde el dictado de marca/modelo con una orden para reescribir la descripción', () => {
    expect(hasDescriptionIntent('Poné que es un Volkswagen Vento', {
      marca: 'Volkswagen', modelo: 'Vento',
    })).toBe(false);
    expect(hasDescriptionIntent('Poné que tiene techo solar')).toBe(true);
  });
});

describe('alcance de edición inferido por valores dictados', () => {
  it('reconoce color, kilometraje, marca, modelo, año y transmisión por sus valores', () => {
    expect([...requestedCarFields('Es blanca con 50000 km', {
      color: 'Blanco', kilometros: 50000,
    })]).toEqual(expect.arrayContaining(['color', 'kilometros']));
    expect([...requestedCarFields('Poné que es un Volkswagen Vento 2022 automático', {
      marca: 'Volkswagen', modelo: 'Vento', anio: 2022, transmision: 'Automático',
    })]).toEqual(expect.arrayContaining(['marca', 'modelo', 'anio', 'transmision']));
  });

  it('aplica valores implícitos mencionados sin cambiar campos vecinos ni borrar la descripción', () => {
    const currentState = {
      marca: 'Toyota', modelo: 'Hilux', anio: 2022, kilometros: 30000,
      color: '', transmision: 'Manual', estado: 'Usado', precio: 35000,
      precio_ars: null, descripcion: 'Hilux en muy buen estado.',
    };
    const proposal = {
      ...currentState, color: 'Blanco', kilometros: 50000,
      transmision: 'Automático', descripcion: 'Descripción regenerada sin pedirla.',
      respuestaAsistente: 'Listo Miguel, la Hilux es blanca y tiene 50.000 km.',
    };

    const result = sanitizeParsedCarResult(proposal, 1500, 'Es blanca con 50000 km', currentState);

    expect(result.color).toBe('Blanco');
    expect(result.kilometros).toBe(50000);
    expect(result.transmision).toBe('Manual');
    expect(result.descripcion).toBeNull();
  });

  it('aplica marca y modelo dictados con “poné que” sin tratarlos como descripción', () => {
    const currentState = {
      marca: 'Toyota', modelo: 'Corolla', anio: 2020, color: 'Gris',
      kilometros: 50000, estado: 'Usado', descripcion: 'Ficha existente.',
    };
    const proposal = {
      ...currentState, marca: 'Volkswagen', modelo: 'Vento', anio: 2022,
      color: 'Blanco', descripcion: 'Descripción no solicitada.',
      respuestaAsistente: 'Listo Miguel.',
    };

    const result = sanitizeParsedCarResult(
      proposal, 1500, 'Poné que es un Volkswagen Vento 2022', currentState,
    );

    expect(result.marca).toBe('Volkswagen');
    expect(result.modelo).toBe('Vento');
    expect(result.anio).toBe(2022);
    expect(result.color).toBe('Gris');
    expect(result.descripcion).toBeNull();
  });
});

describe('Preservación de descripción en parseCarInstruction', () => {
  it('preserva la descripción devolviendo null si currentState ya tenía descripción y solo se modifica el precio', async () => {
    deps.generateText.mockResolvedValue({
      text: JSON.stringify({
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2022,
        kilometros: 35000,
        precio: 25000,
        precio_ars: null,
        estado: 'Usado',
        descripcion: 'Nueva descripción no solicitada generada por IA',
        respuestaAsistente: 'Precio actualizado a USD 25.000.',
      }),
    });

    const existingDesc = 'Toyota Corolla 2022 XEI.\n🚗 Motor 2.0 Dynamic Force 170 CV';
    const result = await parseCarInstruction({
      text: 'cámbiame el precio a 25 mil dólares',
      currentState: {
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2022,
        precio: 22000,
        descripcion: existingDesc,
      },
      rate: 1500,
    });

    // La descripción debe ser null para que no se sobrescriba en el formulario
    expect(result.descripcion).toBeNull();
    expect(result.precio).toBe(25000);
    expect(result.respuestaAsistente).toBe('Precio actualizado a USD 25.000.');
  });

  it('actualiza la descripción cuando el usuario pide explícitamente modificarla porque no le gustó o quiere agregar cosas', async () => {
    deps.generateText.mockResolvedValue({
      text: JSON.stringify({
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2022,
        kilometros: 35000,
        precio: 22000,
        precio_ars: null,
        estado: 'Usado',
        descripcion: 'Toyota Corolla XEI 2022.\n🚗 Motor 2.0 Dynamic Force\n⚙️ Techo solar corredizo',
        respuestaAsistente: 'Descripción actualizada incorporando techo solar.',
      }),
    });

    const existingDesc = 'Toyota Corolla 2022 XEI.\n🚗 Motor 2.0 Dynamic Force';
    const result = await parseCarInstruction({
      text: 'la descripción es bastante poca, agregale que tiene techo solar',
      currentState: {
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2022,
        precio: 22000,
        descripcion: existingDesc,
      },
      rate: 1500,
    });

    // En este caso sí se debe devolver la nueva descripción enriquecida
    expect(result.descripcion).toContain('Techo solar corredizo');
  });

  it('el prompt incluye la prohibición de clichés como "cumple con todos los estándares" y reglas de preservación', () => {
    const promptConDesc = buildCarParsingPrompt({
      text: 'aumentame el precio a 25000',
      currentState: { descripcion: 'Ficha existente' },
      effectiveRate: 1500,
    });

    expect(promptConDesc).toContain('cumple con todos los estándares');
    expect(promptConDesc).toContain('REGLA CRÍTICA DE PRESERVACIÓN DE LA DESCRIPCIÓN');
    expect(promptConDesc).toContain('DEBES asignar obligatoriamente "descripcion": null');
    expect(promptConDesc).toContain('SIN HABLAR MUCHO');
  });
});

describe('Resiliencia, fallbacks y manejo de errores en parseCarInstruction', () => {
  it('conmuta exitosamente al modelo candidato secundario cuando el primario falla o entra en timeout', async () => {
    deps.models.mockReturnValue([
      { name: 'groq-primary', model: { id: 'groq' } },
      { name: 'gemini-fallback', model: { id: 'gemini' } },
    ]);

    // El primer modelo lanza error de timeout / conexión
    deps.generateText
      .mockRejectedValueOnce(new Error('Groq upstream timeout (4500ms)'))
      .mockResolvedValueOnce({
        text: JSON.stringify({
          marca: 'Chevrolet',
          modelo: 'Tracker',
          anio: 2023,
          kilometros: 20000,
          precio: 21000,
          precio_ars: null,
          estado: 'Usado',
          descripcion: 'Tracker Premier',
          respuestaAsistente: 'Listo Miguel, cargué Chevrolet Tracker 2023.',
        }),
      });

    const result = await parseCarInstruction({
      text: 'chevrolet tracker 2023 20000 km 21000 usd',
      currentState: {},
      rate: 1500,
    });

    expect(deps.generateText).toHaveBeenCalledTimes(2);
    expect(result.marca).toBe('Chevrolet');
    expect(result.modelo).toBe('Tracker');
    expect(result.precio).toBe(21000);
  });

  it('lanza HttpError(503) cuando todos los modelos candidatos fallan', async () => {
    deps.models.mockReturnValue([
      { name: 'groq', model: {} },
      { name: 'gemini', model: {} },
    ]);

    deps.generateText
      .mockRejectedValueOnce(new Error('Groq network error'))
      .mockRejectedValueOnce(new Error('Gemini quota exceeded'));

    await expect(
      parseCarInstruction({
        text: 'toyota corolla 2022',
        currentState: {},
      })
    ).rejects.toThrow('No se pudo procesar la instrucción en este momento.');
  });

  it('lanza HttpError(503) si no hay ningún modelo configurado en el registro', async () => {
    deps.models.mockReturnValue([]);

    await expect(
      parseCarInstruction({
        text: 'toyota corolla 2022',
        currentState: {},
      })
    ).rejects.toThrow('Servicio de IA no configurado.');
  });

  it('aborta inmediatamente sin llamar al LLM si la señal ya fue cancelada', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      parseCarInstruction(
        {
          text: 'toyota corolla 2022',
          currentState: {},
        },
        controller.signal
      )
    ).rejects.toThrow();

    expect(deps.generateText).not.toHaveBeenCalled();
  });
});

describe('hasPriceIntent', () => {
  it('retorna false si la orden no menciona precios, dinero ni divisas', () => {
    expect(hasPriceIntent('cambie el año a 2021 y no a 2020')).toBe(false);
    expect(hasPriceIntent('cambio el modelo a Corolla')).toBe(false);
    expect(hasPriceIntent('es año 2021')).toBe(false);
    expect(hasPriceIntent('tiene 35000 km')).toBe(false);
    expect(hasPriceIntent('cambiá el estado a nuevo')).toBe(false);
    expect(hasPriceIntent('toyota corolla 2022 con 35 mil km')).toBe(false);
  });

  it('retorna true cuando se mencionan palabras de precio, dinero o divisas', () => {
    expect(hasPriceIntent('vale 30 millones de pesos')).toBe(true);
    expect(hasPriceIntent('cuesta 25 mil dólares')).toBe(true);
    expect(hasPriceIntent('cámbiame el precio a 20.000')).toBe(true);
    expect(hasPriceIntent('aumentale 2 mil dólares al precio')).toBe(true);
    expect(hasPriceIntent('subile 1 millón')).toBe(true);
    expect(hasPriceIntent('bajale 500 dólares')).toBe(true);
    expect(hasPriceIntent('ponelo en 18000 usd')).toBe(true);
    expect(hasPriceIntent('cotizalo al cambio actual')).toBe(true);
  });
});

describe('Preservación estricta de precios y descarte de valores negados', () => {
  it('NO agrega ni convierte precio en USD si la instrucción no pide precio (ej: "cambie el año a 2021 y no a 2020")', async () => {
    deps.generateText.mockResolvedValue({
      text: JSON.stringify({
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2021,
        kilometros: 35000,
        precio: null,
        precio_ars: 30000000,
        estado: 'Usado',
        descripcion: null,
        respuestaAsistente: 'Listo Miguel, cambié el año a 2021.',
      }),
    });

    const result = await parseCarInstruction({
      text: 'cambie el año a 2021 y no a 2020',
      currentState: {
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2020,
        precio: null,
        precio_ars: 30000000,
      },
      rate: 1500,
    });

    // El año debe ser 2021 (descartando el 2020) y el precio en USD DEBE permanecer en null (NO inventar USD)
    expect(result.anio).toBe(2021);
    expect(result.precio).toBeNull();
    expect(result.precio_ars).toBe(30000000);
    expect(result.respuestaAsistente).toBe('Listo Miguel, cambié el año a 2021.');
  });

  it('NO agrega precio en USD si el usuario solo indicó el valor en pesos sin pedir conversión', async () => {
    deps.generateText.mockResolvedValue({
      text: JSON.stringify({
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2021,
        kilometros: 35000,
        precio: null,
        precio_ars: 30000000,
        estado: 'Usado',
        descripcion: null,
        respuestaAsistente: 'Listo Miguel.',
      }),
    });

    const result = await parseCarInstruction({
      text: 'toyota corolla 2021 con 35 mil km, vale 30 millones de pesos',
      currentState: {},
      rate: 1500,
    });

    expect(result.precio_ars).toBe(30000000);
    expect(result.precio).toBeNull();
  });

  it('no confunde la palabra "cambio" en contexto de año o modelo con orden de cotización cambiaria', () => {
    const rawJson = {
      marca: 'Toyota',
      modelo: 'Corolla',
      anio: 2021,
      kilometros: 35000,
      precio: null,
      precio_ars: 30000000,
      estado: 'Usado',
      descripcion: null,
      respuestaAsistente: 'Listo',
    };

    const sanitized = sanitizeParsedCarResult(rawJson, 1500, 'hacer el cambio de año a 2021', {
      precio: null,
      precio_ars: 30000000,
    });

    // precio DEBE ser null, NO debe calcular 30000000 / 1500 = 20000
    expect(sanitized.precio).toBeNull();
    expect(sanitized.precio_ars).toBe(30000000);
  });
});


it('no inventa una cotización si falla la configuración central', async () => {
  deps.getExchangeRate.mockRejectedValue(Object.assign(new Error('Cotización no disponible'), { status: 503 }));
  await expect(parseCarInstruction({ text: 'convertí 30 millones a dólares' }))
    .rejects.toMatchObject({ status: 503 });
  expect(deps.generateText).not.toHaveBeenCalled();
});
