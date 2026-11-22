import { expect, it } from 'vitest';
import { createCarFormValues, changeCarField, clearCarFieldError } from '../src/lib/carFormState.js';

it('creates independent empty forms and preserves numeric zero while editing', () => {
  const empty = createCarFormValues();
  expect(empty).toEqual({
    propietario: '',
    propietario_entidad: '',
    marca: '',
    modelo: '',
    color: '',
    combustible: '',
    transmision: '',
    ubicacion: 'Resistencia, Chaco',
    anio: '',
    kilometros: '',
    precio: '',
    precio_ars: '',
    descripcion: '',
    estado: 'Usado',
    tipo_vehiculo: 'auto',
  });
  empty.marca = 'Ford';
  expect(createCarFormValues().marca).toBe('');
  expect(createCarFormValues({ estado: 'Nuevo', precio: 0, anio: 2026 }))
    .toMatchObject({ kilometros: 0, precio: 0, precio_ars: '', anio: 2026 });
  expect(createCarFormValues({ tipo_vehiculo: 'moto' }).tipo_vehiculo).toBe('moto');
});

it.each(['', null, undefined])('fills empty mileage only on a change to Nuevo (%s)', (kilometros) => {
  const previous = Object.freeze({ estado: 'Usado', kilometros });
  // Comprueba entradas históricas que están fuera del contrato del formulario.
  expect(Reflect.apply(changeCarField, undefined, [previous, 'estado', 'Nuevo']))
    .toEqual({ estado: 'Nuevo', kilometros: 0 });
  expect(Reflect.apply(changeCarField, undefined, [previous, 'marca', 'Ford']))
    .toMatchObject({ marca: 'Ford', kilometros });
});

it.each([0, 12000, '15000'])('preserves existing mileage %s on a state change', (kilometros) => {
  expect(changeCarField({ ...createCarFormValues(), kilometros }, 'estado', 'Nuevo').kilometros).toBe(kilometros);
});

it('clears related price errors without dropping unrelated field errors', () => {
  const errors = Object.freeze({ precio: 'required', precio_ars: 'invalid', marca: 'required' });
  expect(clearCarFieldError(errors, 'precio_ars')).toEqual({ marca: 'required' });
  expect(clearCarFieldError(errors, 'precio')).toEqual({ precio_ars: 'invalid', marca: 'required' });
  expect(clearCarFieldError(errors, 'marca')).toEqual({ precio: 'required', precio_ars: 'invalid' });
});

it('edita kilometrajes históricos ausentes como cero sin completar fichas nuevas', () => {
  expect(createCarFormValues({ id: 'car', kilometros: null }).kilometros).toBe(0);
  expect(createCarFormValues().kilometros).toBe('');
});
