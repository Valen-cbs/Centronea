import { describe, it, expect } from 'vitest';
import { loginSchema } from '../../api/_schemas/authSchemas.js';
import {
  autoCreateSchema,
  autoUpdateSchema,
  autoQuerySchema,
} from '../../api/_schemas/autoSchemas.js';
import { configUpdateSchema } from '../../api/_schemas/configSchemas.js';
import { uploadSchema, uploadDeleteSchema } from '../../api/_schemas/uploadSchemas.js';
import { parsedCarSchema } from '../../api/_schemas/carParsingSchemas.js';
import { chatRequestSchema } from '../../api/_schemas/chatSchemas.js';
import { transcribeSchema, ttsSchema } from '../../api/_schemas/mediaSchemas.js';

describe('Auth Schemas (loginSchema)', () => {
  it('debe validar exitosamente un usuario y contraseña válidos', () => {
    const result = loginSchema.safeParse({
      username: ' admin ',
      password: 'password123',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.username).toBe('admin');
      expect(result.data.password).toBe('password123');
    }
  });

  it('debe fallar si el usuario está vacío', () => {
    const result = loginSchema.safeParse({
      username: '   ',
      password: 'password123',
    });
    expect(result.success).toBe(false);
  });

  it('debe fallar si la contraseña está ausente', () => {
    const result = loginSchema.safeParse({
      username: 'admin',
    });
    expect(result.success).toBe(false);
  });
});

describe('Auto Schemas (autoCreateSchema & autoUpdateSchema)', () => {
  const validAuto = {
    marca: 'Toyota',
    modelo: 'Corolla',
    anio: '2021',
    kilometros: '45000',
    precio: '18500',
    precio_ars: null,
    descripcion: 'Impecable estado, service oficial',
    estado: 'Usado',
    fotos: ['https://pub-ejemplo.r2.dev/foto1.webp'],
  };

  it('valida URLs y fechas del historial y rechaza versiones de fotos ajenas al formulario', () => {
    const url = validAuto.fotos[0];
    const revision = { url: 'https://photos.example/autos/original.webp', savedAt: '2026-11-15T12:00:00.000Z' };
    for (const schema of [autoCreateSchema, autoUpdateSchema]) {
      expect(schema.parse({ ...validAuto, fotos_historial: { [url]: [revision] } }).fotos_historial[url]).toEqual([revision]);
      expect(schema.safeParse({ ...validAuto, fotos_historial: { [url]: [{ ...revision, url: 'blob:local' }] } }).success).toBe(false);
      expect(schema.safeParse({ ...validAuto, fotos_historial: { [revision.url]: [revision] } }).success).toBe(false);
    }
  });

  it.each([null, undefined, '', '  ', -1, 1.5, true])('rechaza kilometraje ausente o inválido: %s', kilometros => {
    for (const schema of [autoCreateSchema, autoUpdateSchema]) {
      const result = schema.safeParse({ ...validAuto, kilometros });
      expect(result.success).toBe(false);
      expect(result.error.issues.some(issue => issue.path[0] === 'kilometros')).toBe(true);
    }
  });

  it('acepta kilometraje cero tanto en creación como edición', () => {
    expect(autoCreateSchema.parse({ ...validAuto, kilometros: 0 }).kilometros).toBe(0);
    expect(autoUpdateSchema.parse({ ...validAuto, kilometros: '0' }).kilometros).toBe(0);
  });

  it('debe validar y coercer los tipos numéricos correctamente en autoCreateSchema', () => {
    const result = autoCreateSchema.safeParse(validAuto);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.anio).toBe(2021);
      expect(result.data.kilometros).toBe(45000);
      expect(result.data.precio).toBe(18500);
      expect(result.data.marca).toBe('Toyota');
      expect(result.data.tipo_vehiculo).toBe('auto');
    }
  });

  it('debe rechazar la publicación de un auto sin fotos', () => {
    const invalidAuto = { ...validAuto, fotos: [] };
    const result = autoCreateSchema.safeParse(invalidAuto);
    expect(result.success).toBe(false);
  });

  it('acepta las cuatro categorías y rechaza tipos desconocidos', () => {
    for (const tipo_vehiculo of ['auto', 'moto', 'camioneta', 'utilitario']) {
      expect(autoCreateSchema.parse({ ...validAuto, tipo_vehiculo }).tipo_vehiculo).toBe(tipo_vehiculo);
      expect(autoQuerySchema.parse({ tipo_vehiculo }).tipo_vehiculo).toBe(tipo_vehiculo);
    }
    expect(autoCreateSchema.safeParse({ ...validAuto, tipo_vehiculo: 'lancha' }).success).toBe(false);
    expect(autoQuerySchema.safeParse({ tipo_vehiculo: 'lancha' }).success).toBe(false);
    expect(autoUpdateSchema.parse(validAuto).tipo_vehiculo).toBeUndefined();
  });

  it('debe rechazar kilometraje negativo', () => {
    const invalidAuto = { ...validAuto, kilometros: -100 };
    const result = autoCreateSchema.safeParse(invalidAuto);
    expect(result.success).toBe(false);
  });

  it('debe rechazar un año fuera del rango razonable', () => {
    const invalidAuto = { ...validAuto, anio: 1850 };
    const result = autoCreateSchema.safeParse(invalidAuto);
    expect(result.success).toBe(false);
  });

  it('debe proveer valores por defecto en autoQuerySchema', () => {
    const result = autoQuerySchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(1);
      expect(result.data.pageSize).toBe(12);
      expect(result.data.sortBy).toBe('price_desc');
      expect(result.data.estado).toBe('Todos');
    }
  });
});

describe('Config Schemas (configUpdateSchema)', () => {
  it('debe rechazar claves de configuración desconocidas', () => {
    const result = configUpdateSchema.safeParse({
      clave: 'telefono_contacto',
      valor: '+5493624123456',
    });
    expect(result.success).toBe(false);
  });

  it('debe validar que usd_to_ars_rate sea un número mayor a 0', () => {
    const valid = configUpdateSchema.safeParse({
      clave: 'usd_to_ars_rate',
      valor: '1350.50',
    });
    expect(valid.success).toBe(true);

    const invalidZero = configUpdateSchema.safeParse({
      clave: 'usd_to_ars_rate',
      valor: 0,
    });
    expect(invalidZero.success).toBe(false);

    const invalidNegative = configUpdateSchema.safeParse({
      clave: 'usd_to_ars_rate',
      valor: '-1200',
    });
    expect(invalidNegative.success).toBe(false);

    const invalidText = configUpdateSchema.safeParse({
      clave: 'usd_to_ars_rate',
      valor: 'invalido',
    });
    expect(invalidText.success).toBe(false);
  });
});

describe('Upload Schemas (uploadSchema & uploadDeleteSchema)', () => {
  it('debe validar un payload de imagen con dataUrl', () => {
    const result = uploadSchema.safeParse({
      dataUrl: 'data:image/webp;base64,UklGRg==',
      autoId: '00000000-0000-4000-8000-000000000010',
    });
    expect(result.success).toBe(true);
  });

  it('debe fallar si dataUrl no se suministra', () => {
    const result = uploadSchema.safeParse({
      autoId: '00000000-0000-4000-8000-000000000010',
    });
    expect(result.success).toBe(false);
  });

  it('debe validar exitosamente uploadDeleteSchema con urls', () => {
    const result = uploadDeleteSchema.safeParse({
      urls: ['https://r2.centronea.com/autos/foto1.webp', 'https://r2.centronea.com/autos/foto2.webp'],
    });
    expect(result.success).toBe(true);
  });

  it('debe rechazar uploadDeleteSchema si no hay urls o está vacío', () => {
    const result = uploadDeleteSchema.safeParse({
      urls: [],
    });
    expect(result.success).toBe(false);
  });
});

describe('parsedCarSchema (AI extraction coercion)', () => {
  it.each(['-500', -500, '$-500', 'USD -500', 'texto 500', true])('rejects invalid price instead of making it positive: %s', precio => {
    expect(parsedCarSchema.safeParse({ precio, respuestaAsistente: 'Listo' }).success).toBe(false);
  });

  it.each(['-500', -500, '25,5', 25.5, '25.5', '800 km', true])('rejects invalid mileage without changing its value: %s', kilometros => {
    expect(parsedCarSchema.safeParse({ kilometros, respuestaAsistente: 'Listo' }).success).toBe(false);
  });

  it('preserves supported decimal prices and localized thousands', () => {
    const result = parsedCarSchema.parse({ precio: 'USD 25.500,50', precio_ars: '25,5', kilometros: '80.000', respuestaAsistente: 'Listo' });
    expect(result).toMatchObject({ precio: 25500.5, precio_ars: 25.5, kilometros: 80000 });
    expect(parsedCarSchema.safeParse({ anio: 2023.5, respuestaAsistente: 'Listo' }).success).toBe(false);
  });

  it('debe validar y coercer números enviados como cadenas por el modelo de IA', () => {
    const result = parsedCarSchema.safeParse({
      marca: 'Toyota',
      modelo: 'Corolla',
      anio: '2022',
      kilometros: '0',
      precio: '$25.000',
      precio_ars: '30000000',
      estado: 'Nuevo',
      descripcion: 'Auto nuevo',
      respuestaAsistente: 'Listo Miguel',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.anio).toBe(2022);
      expect(result.data.kilometros).toBe(0);
      expect(result.data.precio).toBe(25000);
      expect(result.data.precio_ars).toBe(30000000);
      expect(result.data.estado).toBe('Nuevo');
    }
  });

  it('debe tolerar valores null o undefined en campos opcionales', () => {
    const result = parsedCarSchema.safeParse({
      marca: null,
      modelo: null,
      anio: null,
      kilometros: null,
      precio: null,
      precio_ars: null,
      estado: null,
      descripcion: null,
      respuestaAsistente: 'Faltan datos',
    });

    expect(result.success).toBe(true);
  });
});

describe('Chat Request Schema (chatRequestSchema)', () => {
  it('valida exitosamente un historial de mensajes válido que culmina en rol user', () => {
    const valid = {
      messages: [
        { role: 'assistant', content: 'Hola, ¿en qué te ayudo?' },
        { role: 'user', content: '¿Tienen la Ranger?' },
      ],
      sessionId: 'sess-123',
      mode: 'chat',
    };
    const result = chatRequestSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('rechaza si el último mensaje no es del usuario', () => {
    const invalid = {
      messages: [
        { role: 'user', content: 'Hola' },
        { role: 'assistant', content: 'Hola de vuelta' },
      ],
    };
    const result = chatRequestSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rechaza mensajes que superan los 2500 caracteres', () => {
    const invalid = {
      messages: [
        { role: 'user', content: 'a'.repeat(2501) },
      ],
    };
    const result = chatRequestSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rechaza si la lista de mensajes está vacía', () => {
    const invalid = { messages: [] };
    const result = chatRequestSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });
});

describe('Media & TTS Schemas (transcribeSchema & ttsSchema)', () => {
  it('valida transcribeSchema con audio base64 válido y mimeType soportado', () => {
    const valid = {
      audio: Buffer.from('fake-audio-bytes').toString('base64'),
      mimeType: 'audio/webm',
      provider: 'gemini',
    };
    const result = transcribeSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('rechaza transcribeSchema con base64 corrupto', () => {
    const invalid = {
      audio: 'esto-no-es-base64!',
      mimeType: 'audio/webm',
    };
    const result = transcribeSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('valida ttsSchema con texto, voz válida y rate por defecto', () => {
    const valid = {
      text: 'Hola, bienvenido a Centronea',
      voice: 'es-AR-TomasNeural',
    };
    const result = ttsSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rate).toBe('+4%');
    }
  });

  it('rechaza ttsSchema con texto vacío o voz neural fuera de formato', () => {
    const emptyText = ttsSchema.safeParse({ text: '   ' });
    expect(emptyText.success).toBe(false);

    const invalidVoice = ttsSchema.safeParse({
      text: 'Hola',
      voice: 'voice-invalida',
    });
    expect(invalidVoice.success).toBe(false);
  });
});
