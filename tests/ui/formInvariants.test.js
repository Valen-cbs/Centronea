import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('formInvariants - Verificación Estricta de Reglas de UI y Accesibilidad en Formularios', () => {
  const rootDir = process.cwd();
  const carFieldsGridPath = path.join(rootDir, 'src/components/admin/CarFieldsGrid.jsx');
  const autoFormPath = path.join(rootDir, 'src/components/admin/AutoForm.jsx');

  it('REGLA ESTRICTA 1: CarFieldsGrid no debe contener ningún placeholder con ejemplos aclaratorios', () => {
    const content = fs.readFileSync(carFieldsGridPath, 'utf-8');

    // NINGÚN input debe tener textos con "Ej:", "Ejemplo", "Toyota", "Corolla", "2022", "0 si es nuevo"
    expect(content).not.toMatch(/placeholder\s*=\s*["'`][^"'`]*(?:ej:|ejemplo|toyota|corolla|2022|21000|0\s+si\s+es\s+nuevo)/i);

    // Más estricto aún: CarFieldsGrid no debe definir ningún placeholder en sus inputs
    expect(content).not.toMatch(/<input[^>]+placeholder\s*=/i);
  });

  it('REGLA ESTRICTA 1: AutoForm no debe contener inputs con placeholders con ejemplos', () => {
    const content = fs.readFileSync(autoFormPath, 'utf-8');
    expect(content).not.toMatch(/placeholder\s*=\s*["'`][^"'`]*(?:ej:|ejemplo|toyota|corolla|2022|21000)/i);
  });

  it('REGLA ESTRICTA 1: AdminVoiceAssistant no debe contener ningún placeholder con ejemplos aclaratorios', () => {
    const voiceAssistantPath = path.join(rootDir, 'src/components/admin/AdminVoiceAssistant.jsx');
    const content = fs.readFileSync(voiceAssistantPath, 'utf-8');
    expect(content).not.toMatch(/placeholder\s*=\s*["'`][^"'`]*(?:ej:|ejemplo|toyota|corolla|2022|21000)/i);
  });

  it('CarFieldsGrid debe vincular aria-invalid en todos los campos con validación', () => {
    const content = fs.readFileSync(carFieldsGridPath, 'utf-8');

    expect(content).toContain('aria-invalid={Boolean(errors.marca)}');
    expect(content).toContain('aria-invalid={Boolean(errors.modelo)}');
    expect(content).toContain('aria-invalid={Boolean(errors.anio)}');
    expect(content).toContain('aria-invalid={Boolean(errors.precio)}');
  });

  it('CarFieldsGrid debe marcar con asterisco los campos obligatorios prioritarios', () => {
    const content = fs.readFileSync(carFieldsGridPath, 'utf-8');

    // Marca, Modelo, Año deben tener el indicador visual de requerido
    expect(content).toMatch(/Marca\s*<span[^>]*class(?:Name)?="[^"]*text-rose-500[^"]*"[^>]*>\*<\/span>/);
    expect(content).toMatch(/Modelo[^<]*<span[^>]*class(?:Name)?="[^"]*text-rose-500[^"]*"[^>]*>\*<\/span>/);
    expect(content).toMatch(/Año\s*<span[^>]*class(?:Name)?="[^"]*text-rose-500[^"]*"[^>]*>\*<\/span>/);
  });
});

