/**
 * @vitest-environment happy-dom
 */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { within, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TestRouter as MemoryRouter } from '../helpers/TestRouter.jsx';
import AdminAgent from '../../src/pages/AdminAgent.jsx';
import { ToastProvider } from '../../src/contexts/ToastContext.jsx';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const { mockApiGet, mockApiPut } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockApiPut: vi.fn(),
}));

vi.mock('../../src/lib/apiClient.js', () => ({
  api: {
    get: mockApiGet,
    put: mockApiPut,
  },
}));

const renderAdminAgent = () =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    </ToastProvider>
  );

it('bloquea la edición y escritura tras una lectura fallida y permite reintentar', async () => {
  mockApiGet.mockReset().mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce({ agent_business_guide: 'Guía real guardada' });
  mockApiPut.mockClear();
  renderAdminAgent();
  await screen.findByRole('alert');
  const save = screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Guardar' });
  expect(save.disabled).toBe(true);
  expect(screen.queryByRole('textbox')).toBeNull();
  fireEvent.click(save);
  expect(mockApiPut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByDisplayValue('Guía real guardada');
  expect(save.disabled).toBe(false);
});

describe('AdminAgent Page - Responsive, Modular & Top-Header Save Layout', () => {
  it('keeps pending edits when switching tools and navigates to the selected tool after discarding', async () => {
    renderAdminAgent();
    await waitFor(() => expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined());
    fireEvent.change(screen.getByRole('textbox', { name: /Directivas comerciales/i }), { target: { value: 'Directivas sin guardar.' } });
    mockNavigate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Configurar Carrusel' }));
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByDisplayValue('Directivas sin guardar.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Configurar Carrusel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin/carrusel');
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet.mockResolvedValue({
      agent_business_guide: 'Directivas personalizadas de Centronea Automotores.',
    });
    mockApiPut.mockResolvedValue({ ok: true });
  });

  it('renderiza la cabecera móvil sticky con botón Guardar arriba y la cabecera desktop modular', async () => {
    const { container } = renderAdminAgent();
    expect(requireTestValue(container.querySelector('main'), "container.querySelector('main')").className).toContain('admin-desktop-wide');

    // 1. Cabecera móvil (sm:hidden) con clase sticky
    const mobileHeader = container.querySelector<HTMLElement>('header.admin-page-heading');
    assertTestValue(mobileHeader, "mobileHeader");
    expect(mobileHeader).not.toBeNull();
    expect(mobileHeader.querySelector('.admin-page-toolbar')).not.toBeNull();

    // Botón Volver en móvil
    const mobileVolverBtn = within(mobileHeader).getByRole('button', { name: 'Volver al panel' });
    expect(mobileVolverBtn).not.toBeNull();
    fireEvent.click(mobileVolverBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    // Título en cabecera móvil
    expect(mobileHeader.textContent).toContain('CentroAI');

    // Botón Guardar en cabecera móvil (arriba)
    const mobileSaveBtn = within(mobileHeader).getByRole('button', { name: 'Guardar' });
    expect(mobileSaveBtn).not.toBeNull();
    expect(mobileSaveBtn.textContent).toContain('Guardar');

    // 2. Cabecera desktop (hidden sm:flex glass-panel)
    const desktopHeader = container.querySelector<HTMLElement>('header.admin-page-heading');
    assertTestValue(desktopHeader, "desktopHeader");
    expect(desktopHeader).not.toBeNull();
    expect(desktopHeader.textContent).toContain('CentroAI');
    expect(desktopHeader.textContent).toContain('Volver');
    expect(desktopHeader.textContent).toContain('Guardar');
    expect(desktopHeader.textContent).not.toContain('Directivas en Vivo');

    // Esperar a que cargue la guía desde la API
    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas de Centronea/i)).toBeDefined();
    });
  });

  it('permite guardar las directivas desde la cabecera móvil superior', async () => {
    const { container } = renderAdminAgent();

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const mobileHeader = container.querySelector<HTMLElement>('header.admin-page-heading');
    assertTestValue(mobileHeader, "mobileHeader");
    const mobileSaveBtn = within(mobileHeader).getByRole('button', { name: 'Guardar' });

    fireEvent.click(mobileSaveBtn);

    await waitFor(() => {
      expect(mockApiPut).toHaveBeenCalledWith('/api/config', {
        clave: 'agent_business_guide',
        valor: 'Directivas personalizadas de Centronea Automotores.',
      });
    });

    expect(screen.getByText(/Directivas guardadas correctamente/i)).toBeDefined();
  });

  it('permite guardar las directivas desde la cabecera desktop superior', async () => {
    const { container } = renderAdminAgent();

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const desktopHeader = container.querySelector<HTMLElement>('header.admin-page-heading');
    assertTestValue(desktopHeader, "desktopHeader");
    const desktopSaveBtn = within(desktopHeader).getByRole('button', { name: 'Guardar' });
    fireEvent.click(desktopSaveBtn);

    await waitFor(() => {
      expect(mockApiPut).toHaveBeenCalled();
    });

    expect(screen.getByText(/Directivas guardadas correctamente/i)).toBeDefined();
  });

  it('no contiene botones duplicados redundantes ni textos superfluos como Directivas en Vivo o Markdown plano', async () => {
    render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    // No debe haber botón de Cancelar en el DOM
    expect(screen.queryByRole('button', { name: /cancelar/i })).toBeNull();

    // No debe haber badge de Directivas en Vivo ni Markdown plano
    expect(screen.queryByText(/directivas en vivo/i)).toBeNull();
    expect(screen.queryByText(/markdown plano/i)).toBeNull();

    // La barra inferior solo debe mostrar el contador de caracteres
    expect(screen.getByText(/\d+ caracteres/i)).toBeDefined();
  });

  it('prioriza el editor sin la indicación de formato y conserva el contador', async () => {
    const { container } = renderAdminAgent();
    await screen.findByDisplayValue(/Directivas personalizadas/i);
    expect(container.querySelector('.admin-editor-toolbar')).toBeNull();
    expect(screen.queryByText(/Organizá la guía con/)).toBeNull();
    expect(screen.getByText(/caracteres/i)).toBeDefined();
  });

  it('el textarea del editor posee la clase editor-textarea para tipografía adaptativa y compacta en móviles', async () => {
    render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const textarea = screen.getByRole('textbox', { name: /directivas comerciales del asesor inteligente/i });
    expect(textarea).not.toBeNull();
    expect(textarea.className).toContain('editor-textarea');
    expect(textarea.className).toContain('font-mono');
    expect(textarea.className).toContain('text-xs');
  });

  it('maneja errores al guardar sin bloquear la interfaz ni colapsar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApiPut.mockRejectedValueOnce(new Error('Network error'));

    const { container } = renderAdminAgent();

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const desktopHeader = container.querySelector<HTMLElement>('header.admin-page-heading');
    assertTestValue(desktopHeader, "desktopHeader");
    const desktopSaveBtn = within(desktopHeader).getByRole('button', { name: 'Guardar' });
    fireEvent.click(desktopSaveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Ocurrió un error al guardar las directivas del asesor/i)).toBeDefined();
    });

    // El botón no debe quedar bloqueado
    expect(desktopSaveBtn.getAttribute('disabled')).toBeNull();
  });

  it('no contiene placeholders con ejemplos aclaratorios (Regla 1 estricta)', async () => {
    render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const inputs = screen.queryAllByRole('textbox');
    for (const input of inputs) {
      const placeholder = input.getAttribute('placeholder') || '';
      expect(placeholder).not.toMatch(/ej:/i);
      expect(placeholder).not.toMatch(/ejemplo/i);
    }
  });

  it('detecta cambios sin guardar y abre el modal de confirmación al intentar volver', async () => {
    const { container } = renderAdminAgent();

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    // Sin cambios, hacer click en volver debe navegar directamente
    const mobileHeader = container.querySelector<HTMLElement>('header.admin-page-heading');
    assertTestValue(mobileHeader, "mobileHeader");
    const mobileVolverBtn = within(mobileHeader).getByRole('button', { name: 'Volver al panel' });
    fireEvent.click(mobileVolverBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    mockNavigate.mockClear();

    // Modificar el texto del editor
    const textarea = screen.getByRole('textbox', { name: /directivas comerciales del asesor inteligente/i });
    fireEvent.change(textarea, { target: { value: 'Nuevas directivas modificadas para probar.' } });

    // Debe mostrar la advertencia visual de cambios sin guardar
    expect(screen.getByText(/cambios sin guardar/i)).toBeDefined();

    // Al hacer click en volver con cambios, debe abrir el modal
    fireEvent.click(mobileVolverBtn);
    expect(screen.getByRole('button', { name: /salir sin guardar/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /continuar editando/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /guardar y salir/i })).toBeDefined();

    // Continuar editando cierra el modal
    const continueBtn = screen.getByRole('button', { name: /continuar editando/i });
    fireEvent.click(continueBtn);
    expect(screen.queryByRole('button', { name: /salir sin guardar/i })).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();

    // Reabrir modal y hacer click en Salir sin guardar
    fireEvent.click(mobileVolverBtn);
    const discardBtn = screen.getByRole('button', { name: /salir sin guardar/i });
    fireEvent.click(discardBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');
  });

  it('permite guardar y salir directamente desde el modal de cambios sin guardar', async () => {
    mockApiPut.mockResolvedValueOnce({ ok: true });
    const { container } = renderAdminAgent();

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    // Modificar texto
    const textarea = screen.getByRole('textbox', { name: /directivas comerciales del asesor inteligente/i });
    fireEvent.change(textarea, { target: { value: 'Texto cambiado para guardar y salir.' } });

    // Click en volver abre modal
    const desktopHeader = container.querySelector<HTMLElement>('header.admin-page-heading');
    assertTestValue(desktopHeader, "desktopHeader");
    const desktopVolverBtn = within(desktopHeader).getByRole('button', { name: 'Volver al panel' });
    fireEvent.click(desktopVolverBtn);

    // Click en Guardar y salir
    const saveAndExitBtn = screen.getByRole('button', { name: /guardar y salir/i });
    fireEvent.click(saveAndExitBtn);

    await waitFor(() => {
      expect(mockApiPut).toHaveBeenCalledWith('/api/config', {
        clave: 'agent_business_guide',
        valor: 'Texto cambiado para guardar y salir.',
      });
      expect(mockNavigate).toHaveBeenCalledWith('/admin');
    });
  });
});
