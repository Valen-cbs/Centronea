/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminReport from '../../src/pages/AdminReport.jsx';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});


describe('AdminReport View - Responsive & Mobile Integration', () => {
  it('renderiza la barra de navegación compacta para móvil y la sección desktop', () => {
    const { container } = render(
      <MemoryRouter>
        <AdminReport />
      </MemoryRouter>
    );
    expect(container.querySelector('main').className).toContain('admin-desktop-wide');

    // Botón para volver al panel en móvil y en desktop
    const volverButtons = screen.getAllByRole('button', { name: /volver al panel/i });
    expect(volverButtons.length).toBe(2);

    // Enlace para ver completo en nueva pestaña
    expect(screen.getByRole('link', { name: /ver completo/i })).toBeDefined();
    const verCompletoLink = screen.getByRole('link', { name: /ver completo/i });
    expect(verCompletoLink.getAttribute('target')).toBe('_blank');
    expect(verCompletoLink.getAttribute('href')).toContain('datastudio.google.com/reporting/');

    // En móvil no hay indicador verde de "Informe" ni botones crípticos sin label
    expect(screen.queryByText(/^informe$/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /recargar/i })).toBeNull();

    // Cerrar sesión ya no debe estar presente ni en móvil ni en desktop
    expect(screen.queryByRole('button', { name: /cerrar sesión/i })).toBeNull();

    // Título y contexto limpios sin badges ni textos redundantes estilo IA
    expect(screen.getByRole('heading', { level: 1, name: 'Informe Administrativo' })).toBeDefined();
    expect(screen.getByText('Estadísticas del catálogo de vehículos.')).toBeDefined();
    expect(screen.queryByText(/gestión privada/i)).toBeNull();
    expect(screen.queryByText(/informe en tiempo real/i)).toBeNull();
    expect(screen.queryByText(/^reporte$/i)).toBeNull();

    // Iframe con atributos correctos
    const iframe = screen.getByTitle('Informe administrativo de Centronea');
    expect(iframe).toBeDefined();
    expect(iframe.getAttribute('src')).toContain('datastudio.google.com/embed/reporting/');
  });

  it('permite navegar de regreso al panel administrativo al pulsar Panel', () => {
    mockNavigate.mockClear();
    render(
      <MemoryRouter>
        <AdminReport />
      </MemoryRouter>
    );

    const [mobilePanelBtn] = screen.getAllByRole('button', { name: /volver al panel/i });
    fireEvent.click(mobilePanelBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');
  });

  it('el contenedor del iframe posee clases optimizadas para móvil y proporciones desktop intactas', () => {
    render(
      <MemoryRouter>
        <AdminReport />
      </MemoryRouter>
    );

    const iframe = screen.getByTitle('Informe administrativo de Centronea');
    const container = iframe.parentElement;

    // En móvil debe ocupar altura útil de pantalla (dvh) y tener altura mínima
    expect(container.className).toContain('h-[calc(100dvh-5rem)]');
    expect(container.className).toContain('min-h-[540px]');

    // En tablet conserva proporciones; en PC amplio usa la altura útil del viewport.
    expect(container.className).toContain('sm:h-auto');
    expect(container.className).toContain('sm:aspect-[16/10]');
    expect(container.className).toContain('lg:aspect-[16/9]');
    expect(container.className).toContain('xl:h-[calc(100dvh-13rem)]');
    expect(container.className).toContain('xl:min-h-[520px]');
    expect(container.className).toContain('xl:aspect-auto');
  });
});
