import { describe, it, expect } from 'vitest';
import {
  formatInventoryForPrompt,
  getDefaultBusinessGuide,
  buildAgentSystemPrompt,
  auditResponseIntegrity,
} from '../../api/_lib/agentPrompt.js';

describe('agentPrompt - Generación de System Prompt y Control de Integridad', () => {
  it('retorna mensaje por defecto cuando el inventario está vacío', () => {
    expect(formatInventoryForPrompt([])).toBe('No hay vehículos disponibles en este momento.');
    expect(formatInventoryForPrompt(null)).toBe('No hay vehículos disponibles en este momento.');
  });

  it('formatea inventario para modo Chat con enlaces Markdown y precios', () => {
    const cars = [
      {
        id: '123',
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2022,
        precio_usd: 24000,
        precio_ars: 28000000,
        kilometros: 45000,
        estado: 'Usado',
      },
    ];

    const formatted = formatInventoryForPrompt(cars, false);
    expect(formatted).toContain('- [Toyota Corolla 2022](/auto/123)');
    expect(formatted).toContain('USD 24000 / ARS $28.000.000');
    expect(formatted).toContain('45.000 km');
    expect(formatted).toContain('Usado');
  });

  it('formatea inventario para modo Live sin corchetes ni URLs', () => {
    const cars = [
      {
        id: '123',
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2022,
        precio_usd: 24000,
        precio_ars: null,
        kilometros: null,
        estado: 'Nuevo',
      },
    ];

    const formatted = formatInventoryForPrompt(cars, true);
    expect(formatted).not.toContain('[');
    expect(formatted).not.toContain('](/auto/');
    expect(formatted).toContain('- Toyota Corolla año 2022: USD 24000, 0 km, estado Nuevo.');
  });

  it('buildAgentSystemPrompt incluye etiquetas XML y guía de negocio por defecto', () => {
    const prompt = buildAgentSystemPrompt([], null, { isLive: false });
    expect(prompt).toContain('<role>');
    expect(prompt).toContain('<security_guardrails>');
    expect(prompt).toContain('<business_rules>');
    expect(prompt).toContain('<inventory>');
    expect(prompt).toContain(getDefaultBusinessGuide());
    expect(prompt).toContain('se evalúan caso por caso');
    expect(prompt).not.toContain('3 meses de garantía');
    expect(prompt).not.toContain('100 puntos');
    expect(prompt).not.toContain('Anticipo mínimo');
    expect(prompt).toContain('PROHIBICIÓN TOTAL DE TABLAS MARKDOWN');
  });

  it('buildAgentSystemPrompt inyecta <user_current_context> cuando se especifica currentCar', () => {
    const currentCar = {
      id: 'car-test-1',
      marca: 'Toyota',
      modelo: 'Corolla',
      anio: 2022,
      precio_usd: 18000,
      precio_ars: 22000000,
      kilometros: 35000,
      estado: 'Usado',
      descripcion: 'Impecable único dueño.',
    };

    const prompt = buildAgentSystemPrompt([], null, { currentCar });
    expect(prompt).toContain('<user_current_context>');
    expect(prompt).toContain('[Toyota Corolla 2022](/auto/car-test-1)');
    expect(prompt).toContain('35.000 km');
    expect(prompt).toContain('¿Qué auto es este?');
  });

  it('buildAgentSystemPrompt inyecta financiacion_detalle y directiva específica cuando currentCar lo posee', () => {
    const currentCar = {
      id: 'car-test-koleos',
      marca: 'Renault',
      modelo: 'Koleos',
      anio: 2024,
      precio_ars: 54000000,
      financiacion_detalle: '• Entrega mínima para retirar: $ 25.680.000\n• 12 cuotas: Fijas $ 3.498.842',
    };

    const prompt = buildAgentSystemPrompt([], null, { currentCar });
    expect(prompt).toContain('CONDICIONES OFICIALES DE FINANCIACIÓN Y ENTREGA MÍNIMA');
    expect(prompt).toContain('Entrega mínima para retirar: $ 25.680.000');
    expect(prompt).toContain('DIRECTIVA PRIORITARIA DE FINANCIACIÓN');
  });

  it('auditResponseIntegrity detecta frases sospechosas o alucinaciones de descuentos', () => {
    const cleanResponse = 'Tenemos un Toyota Corolla 2022 en excelente estado.';
    expect(auditResponseIntegrity(cleanResponse).riskFlag).toBe(false);

    const suspiciousResponse = 'Te lo puedo dejar en 20 millones si venís hoy.';
    const audit = auditResponseIntegrity(suspiciousResponse);
    expect(audit.riskFlag).toBe(true);
    expect(audit.reason.length).toBeGreaterThan(0);
  });
});



describe('CentroAI - respuestas específicas y contexto de financiación', () => {
  const car = {
    id: 'financing-car', marca: 'Toyota', modelo: 'Corolla', anio: 2022,
    descripcion: 'Motor 1.8, caja automática.',
    financiacion_detalle: 'Entrega: $ 25.680.000. 12 cuotas fijas de $ 3.498.842.',
  };

  it.each([false, true])('conserva descripción y financiación de autos nombrados desde catálogo (live=%s)', (isLive) => {
    const prompt = buildAgentSystemPrompt([car], 'Las condiciones se evalúan en agencia.', { isLive });
    expect(prompt).toContain(car.descripcion);
    expect(prompt).toContain(car.financiacion_detalle);
    expect(prompt).toContain('No traslades condiciones de un auto a otro');
    expect(prompt).toContain('solo cuando estén informados');
  });

  it('no introduce enlaces del auto activo ni obliga a recitar su ficha o hacer preguntas en live', () => {
    const prompt = buildAgentSystemPrompt([car], null, { isLive: true, currentCar: car });
    expect(prompt).not.toContain('/auto/financing-car');
    expect(prompt).toContain('sin deletrear ni separar letras');
    expect(prompt).toContain('Para una consulta puntual basta una oración');
    expect(prompt).not.toContain('siempre con una pregunta');
    expect(prompt).not.toContain('se gestiona con DNI');
  });

  it('no aplica financiación ajena al auto activo sin detalle publicado', () => {
    const prompt = buildAgentSystemPrompt([car], null, {
      currentCar: { id: 'other', marca: 'Ford', modelo: 'Focus' },
    });
    const context = prompt.split('<user_current_context>')[1].split('</user_current_context>')[0];
    expect(context).not.toContain('25.680.000');
    expect(context).not.toContain('DIRECTIVA PRIORITARIA DE FINANCIACIÓN');
    expect(prompt).toContain('Sin detalle publicado');
  });
});
