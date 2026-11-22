/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, assert, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import AutoForm from '../../src/components/admin/AutoForm.jsx';

describe('AutoForm - Comportamiento de botones de acción y cancelación', () => {
  const mockCar = normalizeAutoRow({
    id: 'car-123',
    marca: 'Volkswagen',
    modelo: 'Golf GTI',
    anio: 2021,
    kilometros: 35000,
    precio: 28000,
    precio_ars: null,
    estado: 'Usado',
    descripcion: 'Excelente estado general',
    fotos: ['https://r2.centronea.com/autos/golf1.webp'],
  });

  it('muestra "Publicar vehículo" y "Limpiar formulario" en modo de creación (sin currentAuto)', () => {
    const onCancelMock = vi.fn();
    const onSubmitMock = vi.fn();

    render(
      <AutoForm
        currentAuto={null}
        onCancel={onCancelMock}
        onSubmit={onSubmitMock}
        saving={false}
      />
    );

    // Botón principal
    expect(screen.getByRole('button', { name: 'Publicar vehículo' })).toBeDefined();

    // Botón secundario inferior debe decir "Limpiar formulario"
    const clearButton = screen.getByRole('button', { name: 'Limpiar formulario' });
    expect(clearButton).toBeDefined();

    // No debe existir el botón superior de "Cancelar edición"
    expect(screen.queryByRole('button', { name: 'Cancelar edición' })).toBeNull();

    // Al clickear "Limpiar formulario", NO debe llamar onCancel (solo resetea el formulario internamente)
    fireEvent.click(clearButton);
    expect(onCancelMock).not.toHaveBeenCalled();
  });

  it('el botón "Limpiar formulario" funciona aunque onCancel no sea pasado (como en AdminPanel)', () => {
    // AdminPanel no pasa onCancel cuando currentAuto es null — no debe crashear
    render(
      <AutoForm
        currentAuto={null}
        onSubmit={vi.fn()}
        saving={false}
      />
    );

    const clearButton = screen.getByRole('button', { name: 'Limpiar formulario' });
    expect(clearButton).toBeDefined();
    // No debe lanzar error al hacer click
    expect(() => fireEvent.click(clearButton)).not.toThrow();
  });

  it('transforma el botón inferior a "Cancelar edición" y muestra botón superior al editar (con currentAuto)', () => {
    const onCancelMock = vi.fn();
    const onSubmitMock = vi.fn();

    render(
      <AutoForm
        currentAuto={mockCar}
        onCancel={onCancelMock}
        onSubmit={onSubmitMock}
        saving={false}
      />
    );

    // Botón principal
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDefined();

    // Deben existir 2 botones con texto "Cancelar edición" (arriba y abajo)
    const cancelButtons = screen.getAllByRole('button', { name: 'Cancelar edición' });
    expect(cancelButtons.length).toBe(2);

    // No debe aparecer "Limpiar formulario" cuando se edita
    expect(screen.queryByRole('button', { name: 'Limpiar formulario' })).toBeNull();

    // Al hacer click en el botón inferior de cancelar edición, se dispara onCancel
    fireEvent.click(cancelButtons[1]);
    expect(onCancelMock).toHaveBeenCalledTimes(1);

    // Al hacer click en el botón superior de cancelar edición, también se dispara onCancel
    fireEvent.click(cancelButtons[0]);
    expect(onCancelMock).toHaveBeenCalledTimes(2);
  });

  it('el contenedor de acciones superior posee clases responsivas para evitar desbordes en móvil', () => {
    render(
      <AutoForm
        currentAuto={mockCar}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
        saving={false}
      />
    );

    const cancelTopBtn = screen.getAllByRole('button', { name: 'Cancelar edición' })[0];
    const actionsContainer = cancelTopBtn.parentElement;
    assert.isNotNull(actionsContainer);

    // Debe ser flex-col en mobile para apilarse limpiamente y sm:flex-row en desktop
    expect(actionsContainer.className).toContain('flex-col');
    expect(actionsContainer.className).toContain('sm:flex-row');
    expect(actionsContainer.className).toContain('w-full');
    expect(actionsContainer.className).toContain('min-w-0');
    expect(cancelTopBtn.className).toContain('w-full');
    expect(cancelTopBtn.className).toContain('sm:w-auto');
  });
});
