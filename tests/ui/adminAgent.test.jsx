/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminAgent from '../../src/pages/AdminAgent.jsx';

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
    get: (...args) => mockApiGet(...args),
    put: (...args) => mockApiPut(...args),
  },
}));

describe('AdminAgent Page - Responsive, Modular & Top-Header Save Layout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet.mockResolvedValue({
      agent_business_guide: 'Directivas personalizadas de Centronea Automotores.',
    });
    mockApiPut.mockResolvedValue({ ok: true });
  });

  it('renderiza la cabecera móvil sticky con botón Guardar arriba y la cabecera desktop modular', async () => {
    const { container } = render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    // 1. Cabecera móvil (sm:hidden) con clase sticky
    const mobileHeader = container.querySelector('header.sm\\:hidden');
    expect(mobileHeader).not.toBeNull();
    expect(mobileHeader.className).toContain('sticky');

    // Botón Volver en móvil
    const mobileVolverBtn = mobileHeader.querySelector('button:first-of-type');
    expect(mobileVolverBtn).not.toBeNull();
    fireEvent.click(mobileVolverBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    // Título en cabecera móvil
    expect(mobileHeader.textContent).toContain('CentroAI (Asesor IA)');

    // Botón Guardar en cabecera móvil (arriba)
    const mobileSaveBtn = mobileHeader.querySelector('button:last-of-type');
    expect(mobileSaveBtn).not.toBeNull();
    expect(mobileSaveBtn.textContent).toContain('Guardar');

    // 2. Cabecera desktop (hidden sm:flex glass-panel)
    const desktopHeader = container.querySelector('section.hidden.sm\\:flex');
    expect(desktopHeader).not.toBeNull();
    expect(desktopHeader.textContent).toContain('CentroAI (Asesor de IA)');
    expect(desktopHeader.textContent).toContain('Volver');
    expect(desktopHeader.textContent).toContain('Guardar');
    expect(desktopHeader.textContent).not.toContain('Directivas en Vivo');

    // Esperar a que cargue la guía desde la API
    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas de Centronea/i)).toBeDefined();
    });
  });

  it('permite guardar las directivas desde la cabecera móvil superior', async () => {
    const { container } = render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const mobileHeader = container.querySelector('header.sm\\:hidden');
    const mobileSaveBtn = mobileHeader.querySelector('button:last-of-type');

    fireEvent.click(mobileSaveBtn);

    await waitFor(() => {
      expect(mockApiPut).toHaveBeenCalledWith('/api/config', {
        clave: 'agent_business_guide',
        valor: 'Directivas personalizadas de Centronea Automotores.',
      });
    });

    expect(screen.getByText(/¡Guía del Asesor Virtual guardada exitosamente!/i)).toBeDefined();
  });

  it('permite guardar las directivas desde la cabecera desktop superior', async () => {
    const { container } = render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const desktopHeader = container.querySelector('section.hidden.sm\\:flex');
    const desktopSaveBtn = desktopHeader.querySelector('button:last-of-type');
    fireEvent.click(desktopSaveBtn);

    await waitFor(() => {
      expect(mockApiPut).toHaveBeenCalled();
    });

    expect(screen.getByText(/¡Guía del Asesor Virtual guardada exitosamente!/i)).toBeDefined();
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

  it('el banner de ayuda de formato no trunca el texto en móviles (sin clase truncate y con leading-snug)', async () => {
    const { container } = render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    // Buscar el contenedor del mensaje del banner
    const bannerText = container.querySelector('p.leading-snug');
    expect(bannerText).not.toBeNull();
    expect(bannerText.className).not.toContain('truncate');
    expect(bannerText.textContent).toContain('Podés organizar por bloques con corchetes [SECCIÓN] y listas con viñetas.');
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

    const { container } = render(
      <MemoryRouter>
        <AdminAgent />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Directivas personalizadas/i)).toBeDefined();
    });

    const desktopHeader = container.querySelector('section.hidden.sm\\:flex');
    const desktopSaveBtn = desktopHeader.querySelector('button:last-of-type');
    fireEvent.click(desktopSaveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Ocurrió un error al guardar la guía del asesor/i)).toBeDefined();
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
});
