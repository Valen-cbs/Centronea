import { describe, it, expect } from 'vitest';
import { validateCarForm } from '../src/lib/carForm.js';

describe('validateCarForm (Reglas de negocio y Usabilidad)', () => {
  const baseValidCar = {
    marca: 'Ford',
    modelo: 'Ranger Limited',
    anio: 2023,
    kilometros: 15000,
    precio: 35000,
    precio_ars: null,
    estado: 'Usado',
    descripcion: 'Único dueño',
  };

  it('debe validar exitosamente un vehículo completo con al menos una foto', () => {
    const { isValid, errors } = validateCarForm(baseValidCar, 1);
    expect(isValid).toBe(true);
    expect(Object.keys(errors)).toHaveLength(0);
  });

  it('debe rechazar la publicación si faltan fotos', () => {
    const { isValid, errors } = validateCarForm(baseValidCar, 0);
    expect(isValid).toBe(false);
    expect(errors.fotos).toBeDefined();
  });

  it('debe requerir marca y modelo obligatorios', () => {
    const { isValid, errors } = validateCarForm({ ...baseValidCar, marca: '', modelo: ' ' }, 1);
    expect(isValid).toBe(false);
    expect(errors.marca).toBeDefined();
    expect(errors.modelo).toBeDefined();
  });

  it('debe rechazar año fuera de rango o con formato inválido', () => {
    const invalidYear = validateCarForm({ ...baseValidCar, anio: '25' }, 1);
    expect(invalidYear.isValid).toBe(false);
    expect(invalidYear.errors.anio).toBeDefined();

    const futureYear = validateCarForm({ ...baseValidCar, anio: 2150 }, 1);
    expect(futureYear.isValid).toBe(false);
    expect(futureYear.errors.anio).toBeDefined();
  });

  it('debe requerir al menos un precio (USD o ARS)', () => {
    const { isValid, errors } = validateCarForm({ ...baseValidCar, precio: '', precio_ars: null }, 1);
    expect(isValid).toBe(false);
    expect(errors.precio).toBeDefined();
  });

  it('debe aceptar precio en ARS si no hay USD', () => {
    const { isValid, errors } = validateCarForm({ ...baseValidCar, precio: null, precio_ars: 45000000 }, 1);
    expect(isValid).toBe(true);
    expect(errors.precio).toBeUndefined();
  });

  it('debe rechazar kilometraje negativo', () => {
    const { isValid, errors } = validateCarForm({ ...baseValidCar, kilometros: -50 }, 1);
    expect(isValid).toBe(false);
    expect(errors.kilometros).toBeDefined();
  });

  it('debe permitir kilometraje 0 para vehículos nuevos', () => {
    const { isValid, errors } = validateCarForm({ ...baseValidCar, estado: 'Nuevo', kilometros: 0 }, 1);
    expect(isValid).toBe(true);
    expect(errors.kilometros).toBeUndefined();
  });
});

it.each([
  ['anio', '2023.5'], ['anio', '20x3'], ['precio', -1], ['precio', 0],
  ['kilometros', 1.5], ['estado', 'inventado'],
])('rejects invalid vehicle values consistently: %s=%j', (field, value) => {
  const values = { marca:'Ford', modelo:'Ranger', anio:2023, precio:10000, kilometros:10, estado:'Usado', [field]: value };
  const result = validateCarForm(values, 1);
  expect(result.isValid).toBe(false);
  expect(result.errors[field]).toBeTruthy();
});
