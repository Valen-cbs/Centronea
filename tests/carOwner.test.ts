import { expect, it } from 'vitest';
import { carWriteSchema, carUpdateSchema } from '../shared/carSchemas.js';
import { normalizeCarPayload } from '../src/lib/carForm.js';
import { createCarFormValues } from '../src/lib/carFormState.js';
import { normalizeAutoRow } from '../src/lib/carNormalizer.js';
import { toPublicAuto } from '../api/_services/autoService.js';

const car = { marca: 'Toyota', modelo: 'Corolla', anio: 2023, kilometros: 10, precio: 20000,
  fotos: ['https://example.com/car.webp'] };

it.each(['Miguel', 'Caruso', 'Ambos', null])('permite propietario %s sin entidad', propietario => {
  expect(carWriteSchema.parse({ ...car, propietario }).propietario).toBe(propietario);
});

it('exige un nombre escrito para otra entidad y rechaza propietarios desconocidos', () => {
  for (const schema of [carWriteSchema, carUpdateSchema]) {
    for (const propietario_entidad of [undefined, null, '', '   ']) {
      expect(schema.safeParse({ ...car, propietario: 'Otra entidad', propietario_entidad }).success).toBe(false);
    }
    expect(schema.parse({ ...car, propietario: 'Otra entidad', propietario_entidad: '  Agencia Sur  ' }).propietario_entidad).toBe('Agencia Sur');
    expect(schema.safeParse({ ...car, propietario: 'Desconocido' }).success).toBe(false);
  }
});

it('conserva la entidad al editar y elimina el nombre al cambiar de propietario', () => {
  const row = normalizeAutoRow({ ...car, id: 'one', propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' });
  const values = createCarFormValues(row);
  expect(normalizeCarPayload(values, car.fotos)).toMatchObject({ propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' });
  expect(normalizeCarPayload({ ...values, propietario: 'Miguel' }, car.fotos)).toMatchObject({ propietario: 'Miguel', propietario_entidad: null });
  expect(normalizeCarPayload({ ...values, propietario: '' }, car.fotos)).toMatchObject({ propietario: null, propietario_entidad: null });
});

it('no expone propietario ni entidad en las respuestas públicas', () => {
  expect(toPublicAuto({ ...car, propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur', fotos_historial: { private: [] } })).toEqual(car);
  expect(normalizeAutoRow({ id: 'car', ...car })).not.toHaveProperty('propietario');
});

it('conserva propietarios omitidos en payloads de clientes anteriores', () => {
  expect(carUpdateSchema.parse(car)).not.toHaveProperty('propietario');
  expect(createCarFormValues(car)).toMatchObject({ propietario: '', propietario_entidad: '' });
});
