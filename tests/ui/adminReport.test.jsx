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
  it('keeps inventory navigation available from the desktop tools shell', () => {
    render(<MemoryRouter><AdminReport /></MemoryRouter>);
    for (const name of ['Publicados', 'Vendidos', 'Papelera']) {
      expect(screen.getByRole('button', { name, exact: true })).toBeDefined();
    }
    expect(screen.queryByRole('button', { name: 'Nuevo vehículo', exact: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publicar nuevo vehículo', exact: true })).toBeNull();
    expect(screen.getByRole('button', { name: 'Volver al panel', exact: true })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Configurar Carrusel', exact: true })).toBeDefined();
  });
  it('returns directly to the selected inventory section from the sidebar', () => {
    mockNavigate.mockClear();
    render(<MemoryRouter><AdminReport /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos', exact: true }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin', { state: { adminView: 'sold' } });
  });
  it('renderiza la barra de navegación compacta para móvil y la sección desktop', () => {
    const { container } = render(
      <MemoryRouter>
        <AdminReport />
      </MemoryRouter>
    );
    expect(container.querySelector('main').className).toContain('admin-desktop-wide');

    // Botón para volver al panel en móvil y en desktop
    const volverButtons = screen.getAllByRole('button', { name: /volver al panel/i });
    expect(volverButtons.length).toBe(1);

    // Enlace para ver completo en nueva pestaña
    expect(screen.getByRole('link', { name: /ver completo/i })).toBeDefined();
    const verCompletoLink = screen.getByRole('link', { name: /ver completo/i });
    expect(verCompletoLink.getAttribute('target')).toBe('_blank');
    expect(verCompletoLink.getAttribute('href')).toContain('datastudio.google.com/reporting/');

    // En móvil no hay indicador verde de "Informe" ni botones crípticos sin label
    expect(screen.queryByText(/^informe$/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /recargar/i })).toBeNull();

    // Cerrar sesión vive al pie de la barra lateral, junto a la navegación común
    expect(screen.getByRole('button', { name: /cerrar sesión/i }).closest('.admin-sidebar-footer')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Inicio', exact: true })).toBeDefined();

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
    expect(container.className).toContain('admin-report-frame');

    // En tablet conserva proporciones; en PC amplio usa la altura útil del viewport.
    expect(iframe.getAttribute('sandbox')).toContain('allow-scripts');
    expect(iframe.getAttribute('src')).toContain('/embed/reporting/');
  });
});
