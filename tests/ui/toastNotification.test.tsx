/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Toast from '../../src/components/Toast.jsx';
import { ToastProvider, useToast } from '../../src/contexts/ToastContext.jsx';

function TestTrigger() {
  const { success, error, info } = useToast();
  return (
    <div>
      <button onClick={() => success('Auto cargado correctamente')}>
        Disparar Exito
      </button>
      <button onClick={() => error('Error al guardar vehículo')}>
        Disparar Error
      </button>
      <button onClick={() => info('Información del sistema')}>
        Disparar Info
      </button>
    </div>
  );
}

describe('Unified Toast Notification System', () => {
  it('renderiza la notificación en la parte superior con diseño moderno y accesible', () => {
    render(<Toast message="Auto cargado correctamente" type="success" onClose={vi.fn()} />);

    const toastElement = screen.getByRole('status');
    expect(toastElement).toBeDefined();

    // Verificación de posición: parte superior (top-4 en móvil, top-5 en desktop), no inferior
    expect(toastElement.className).toContain('top-4');
    expect(toastElement.className).toContain('sm:top-5');
    expect(toastElement.className).not.toContain('bottom-');

    // Verificación de mensaje conciso
    expect(screen.getByText('Auto cargado correctamente')).toBeDefined();
  });

  it('permite cerrar la notificación manualmente al pulsar el botón X', () => {
    const handleClose = vi.fn();
    render(<Toast message="Auto cargado correctamente" type="success" onClose={handleClose} />);

    const closeBtn = screen.getByRole('button', { name: /cerrar notificación/i });
    fireEvent.click(closeBtn);

    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('ToastProvider y useToast gestionan el ciclo de vida del toast de forma reactiva', async () => {
    vi.useFakeTimers();

    render(
      <ToastProvider>
        <TestTrigger />
      </ToastProvider>
    );

    // Al inicio no hay toast visible
    expect(screen.queryByRole('status')).toBeNull();

    // Disparar toast de éxito
    fireEvent.click(screen.getByText('Disparar Exito'));
    expect(screen.getByText('Auto cargado correctamente')).toBeDefined();

    // Auto-cierre transcurrido el tiempo (3200ms)
    act(() => {
      vi.advanceTimersByTime(3500);
    });

    expect(screen.queryByText('Auto cargado correctamente')).toBeNull();

    vi.useRealTimers();
  });

  it('renderiza un botón de acción interactivo (ej: Ver papelera) y lo ejecuta al clickearlo', () => {
    const handleAction = vi.fn();
    const handleClose = vi.fn();
    render(
      <Toast
        message="Vehículo eliminado correctamente"
        type="success"
        onClose={handleClose}
        action={{
          label: 'Ver papelera',
          onClick: handleAction,
        }}
      />
    );

    expect(screen.getByText('Vehículo eliminado correctamente')).toBeDefined();
    const actionBtn = screen.getByRole('button', { name: /ver papelera/i });
    expect(actionBtn).toBeDefined();

    fireEvent.click(actionBtn);
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('ToastProvider pasa la acción interactiva a través de showToast', () => {
    const handleAction = vi.fn();
    function ActionTrigger() {
      const { showToast } = useToast();
      return (
        <button
          onClick={() =>
            showToast('Vehículo eliminado correctamente', 'success', 5000, {
              label: 'Ver papelera',
              onClick: handleAction,
            })
          }
        >
          Borrar Auto
        </button>
      );
    }

    render(
      <ToastProvider>
        <ActionTrigger />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText('Borrar Auto'));
    expect(screen.getByText('Vehículo eliminado correctamente')).toBeDefined();
    const actionBtn = screen.getByRole('button', { name: /ver papelera/i });
    expect(actionBtn).toBeDefined();

    fireEvent.click(actionBtn);
    expect(handleAction).toHaveBeenCalledTimes(1);
  });

  it('useToast provee fallback seguro cuando se renderiza fuera de ToastProvider', () => {
    function StandaloneComponent() {
      const { success } = useToast();
      return <button onClick={() => success('Test')}>Probar</button>;
    }

    // No debe lanzar excepción
    expect(() => render(<StandaloneComponent />)).not.toThrow();
  });
});
