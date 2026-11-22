/**
 * @vitest-environment happy-dom
 */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import type { PropsWithChildren } from 'react';
import type { CarouselConfig } from '../../src/contexts/ConfigContext.jsx';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import AdminCarousel from '../../src/pages/AdminCarousel.jsx';
import CarouselSelectionTab from '../../src/components/admin/CarouselSelectionTab.jsx';
import { ToastProvider as ActualToastProvider } from '../../src/contexts/ToastContext.jsx';
import { TestRouter } from '../helpers/TestRouter.jsx';
const ToastProvider = ({ children }: PropsWithChildren) => <TestRouter><ActualToastProvider>{children}</ActualToastProvider></TestRouter>;

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => ({
  ...await vi.importActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

const { sampleAutos } = vi.hoisted(() => ({
  sampleAutos: [
    { id: '1', marca: 'Toyota', modelo: 'Corolla', anio: 2022, precio: 22000, precio_ars: 25000000, estado: 'Usado', fotos: ['/car1.jpg'] },
    { id: '2', marca: 'Ford', modelo: 'Ranger', anio: 2023, precio: 38000, precio_ars: 43000000, estado: 'Nuevo', fotos: ['/car2.jpg'] },
    { id: '3', marca: 'Volkswagen', modelo: 'Amarok', anio: 2021, precio: 30000, precio_ars: 34000000, estado: 'Usado', fotos: ['/car3.jpg'] },
    { id: '4', marca: 'Toyota', modelo: 'Hilux', anio: 2024, precio: 45000, precio_ars: 51000000, estado: 'Nuevo', fotos: ['/car4.jpg'] },
  ],
}));

const mockUpdateCarouselConfig = vi.fn();
const mockCarouselConfig = {
  initialCars: [sampleAutos[0], sampleAutos[1], sampleAutos[2]],
  savedAt: 12345678,
};

const mockConfigValue = {
  carouselConfig: mockCarouselConfig as CarouselConfig | null,
  updateCarouselConfig: mockUpdateCarouselConfig,
  usdToArsRate: 1150,
};

vi.mock('../../src/services/catalogService.js', () => ({
  getCachedAdminCatalog: vi.fn(),
  fetchAdminAutosRows: vi.fn().mockResolvedValue({ data: sampleAutos, total: sampleAutos.length }),
}));

vi.mock('../../src/hooks/useVehiclesQuery.js', () => ({
  useVehiclesQuery: () => ({
    autos: sampleAutos,
    loading: false,
    isNavigating: false,
    error: '',
    pagination: { page: 1, pageSize: 100, total: sampleAutos.length, totalPages: 1, hasMore: false },
    refetch: vi.fn(),
  }),
}));

vi.mock('../../src/contexts/ConfigContext.jsx', () => ({
  useConfig: () => mockConfigValue,
}));

const renderAdminCarousel = (ui = <AdminCarousel />) =>
  render(
    <ToastProvider>
      {ui}
    </ToastProvider>
  );

describe('AdminCarousel View & Filter Features', () => {
  it('permite retirar selecciones que salieron del catálogo y evita volver a publicarlas', async () => {
    mockConfigValue.carouselConfig = { ...mockCarouselConfig, cycle1Cars: [{ id: 'retired', marca: 'Auto', modelo: 'Retirado', precio: 1000 }] };
    renderAdminCarousel();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Retirá de los ciclos los vehículos que ya no están en el catálogo.');
    expect(mockUpdateCarouselConfig).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Ciclo 1 1\/5/ }));
    const retired = screen.getByRole<HTMLInputElement>('checkbox', { name: /Auto Retirado/ });
    expect(retired.checked).toBe(true);
    expect(retired.disabled).toBe(false);
    fireEvent.click(retired);
    expect(screen.queryByText('Fuera de catálogo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(mockUpdateCarouselConfig).toHaveBeenCalledTimes(1));
    expect(mockUpdateCarouselConfig.mock.calls[0][0].cycle1Cars).toEqual([]);
  });

  it.each([false, true])('preserves a dirty selection when config revalidates (remote change: %s)', remoteChanged => {
    const view = renderAdminCarousel();
    fireEvent.click(requireTestValue(screen.getAllByRole<HTMLInputElement>('checkbox').find(input => !input.checked), "screen.getAllByRole<HTMLInputElement>('checkbox').find(input => !input.checked)"));
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').filter(input => input.checked)).toHaveLength(4);
    mockConfigValue.carouselConfig = { ...mockCarouselConfig, ...(remoteChanged ? { initialCars: sampleAutos.slice(1) } : {}) };
    view.rerender(<ToastProvider><AdminCarousel /></ToastProvider>);
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').filter(input => input.checked)).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: /Volver al panel/i }));
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('does not apply another selection or start a second save while publishing', async () => {
    const { promise, resolve: finish } = Promise.withResolvers<void>();
    mockUpdateCarouselConfig.mockReturnValueOnce(promise);
    renderAdminCarousel();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    const group = screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('group', { name: 'Configuración del carrusel' });
    expect(group.disabled).toBe(true);
    fireEvent.click(requireTestValue(screen.getAllByRole<HTMLInputElement>('checkbox').find(input => !input.checked), "screen.getAllByRole<HTMLInputElement>('checkbox').find(input => !input.checked)"));
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').filter(input => input.checked)).toHaveLength(3);
    expect(mockUpdateCarouselConfig).toHaveBeenCalledOnce();
    await act(async () => { finish(); });
    expect(group.disabled).toBe(false);
  });

  it('asks before changing tools with unsaved selections and keeps the selected navigation destination', () => {
    renderAdminCarousel();
    const checkbox = screen.getAllByRole<HTMLInputElement>('checkbox').find(input => !input.checked);
    fireEvent.click(requireTestValue(checkbox, "checkbox"));
    mockNavigate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'CentroAI (Asesor IA)' }));
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin/asesor');
  });

  it('protects pending carousel selections before opening the exchange-rate tool', () => {
    renderAdminCarousel();
    fireEvent.click(requireTestValue(screen.getAllByRole<HTMLInputElement>('checkbox').find(input => !input.checked), "screen.getAllByRole<HTMLInputElement>('checkbox').find(input => !input.checked)"));
    mockNavigate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Cotización del Dólar' }));
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin', { state: { openRateConfig: true } });
  });
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockConfigValue.carouselConfig = mockCarouselConfig;
  });

  it('does not restore an unidentified legacy active cycle as the principal selection', () => {
    mockConfigValue.carouselConfig = null;
    localStorage.setItem('centronea_hero_cars', JSON.stringify(sampleAutos.slice(0, 3)));
    renderAdminCarousel();
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').every(input => !input.checked)).toBe(true);
  });

  it('restores all four cycles from the complete local backup', () => {
    mockConfigValue.carouselConfig = null;
    const config = {
      initialCars: [sampleAutos[0]],
      cycle1Cars: [sampleAutos[1]],
      cycle2Cars: [sampleAutos[2]],
      cycle3Cars: [sampleAutos[3]],
    };
    localStorage.setItem('centronea_carousel_config', JSON.stringify(config));
    renderAdminCarousel();
    for (const cycle of [0, 1, 2, 3]) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`Ciclo ${cycle}.*1/5`) }));
      expect(screen.getAllByRole<HTMLInputElement>('checkbox').filter(input => input.checked)).toHaveLength(1);
    }
  });

  it('renderiza la vista dedicada del carrusel con botón de volver al panel', () => {
    const { container } = renderAdminCarousel();
    expect(requireTestValue(container.querySelector('main'), "container.querySelector('main')").className).toContain('admin-desktop-wide');

    // Botones para volver al panel (móvil y desktop)
    const volverButtons = screen.getAllByRole('button', { name: /volver/i });
    expect(volverButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(volverButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    // Título principal en la cabecera
    expect(screen.getByRole('heading', { level: 1, name: 'Carrusel de portada' })).toBeDefined();

    // NO debe existir el botón "Restablecer por defecto" ni el badge "Rotación 6h / 24h"
    expect(screen.queryByText(/restablecer por defecto/i)).toBeNull();
    expect(screen.queryByText(/rotación 6h \/ 24h/i)).toBeNull();
  });

  it('permite alternar entre la pestaña de selección y la de cronograma', () => {
    renderAdminCarousel();

    const scheduleTabBtn = screen.getByRole('button', { name: /cronograma/i });
    fireEvent.click(scheduleTabBtn);

    expect(screen.getByText(/Desglose de los 4 Ciclos/i)).toBeDefined();
    // El modo de prueba ya no está en el cronograma, se trasladó a Ayuda
    expect(screen.queryByText(/Forzar Ciclo en Pantalla/i)).toBeNull();

    const selectionTabBtn = screen.getByRole('button', { name: /selección de autos/i });
    fireEvent.click(selectionTabBtn);

    expect(screen.getByRole('textbox', { name: 'Buscar vehículos para el carrusel' })).toBeDefined();
  });

  it('permite ordenar por precio, filtrar por seleccionados y buscar por texto en CarouselSelectionTab', () => {
    const onSearchChange = vi.fn();
    const onOnlySelectedChange = vi.fn();
    const onSortChange = vi.fn();
    const onResetFilters = vi.fn();
    const onToggleCar = vi.fn();

    render(
      <CarouselSelectionTab
        searchQuery=""
        onSearchChange={onSearchChange}
        onlySelected={false}
        onOnlySelectedChange={onOnlySelectedChange}
        sortBy="price_desc"
        onSortChange={onSortChange}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
        loading={false}
        filteredAutos={sampleAutos}
        selectedCars={[sampleAutos[0]]}
        onToggleCar={onToggleCar}
      />
    );

    // Búsqueda
    const searchInput = screen.getByRole('textbox', { name: 'Buscar vehículos para el carrusel' });
    fireEvent.change(searchInput, { target: { value: 'Hilux' } });
    expect(onSearchChange).toHaveBeenCalledWith('Hilux');

    // Desplegable de Ordenamiento (por defecto mayor a menor precio)
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar vehículos: Mayor precio' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Menor precio' }));
    expect(onSortChange).toHaveBeenCalledWith('price_asc');
    expect(screen.queryByRole('combobox')).toBeNull();

    // Botón de solo marcados / seleccionados
    const onlySelectedBtn = screen.getByRole('button', { name: /marcados/i });
    fireEvent.click(onlySelectedBtn);
    expect(onOnlySelectedChange).toHaveBeenCalledWith(true);

    // Comprobar que NO existe el desplegable de estado (eliminado según pedido)
    expect(screen.queryByLabelText(/filtrar por estado/i)).toBeNull();

    // Comprobar que existe el botón redondo de limpiar filtros cuando hasActiveFilters es true
    const resetFilterBtn = screen.getByRole('button', { name: /^limpiar filtros$/i });
    expect(resetFilterBtn).toBeDefined();
    fireEvent.click(resetFilterBtn);
    expect(onResetFilters).toHaveBeenCalledTimes(1);

    // Comprobar que NO hay botón de restablecer por defecto
    expect(screen.queryByText(/restablecer por defecto/i)).toBeNull();
  });

  it('mantiene arriba la selección guardada sin reordenar al marcar, y oculta el aviso visual de cambios', () => {
    renderAdminCarousel();
    const labels = () => screen.getAllByRole<HTMLInputElement>('checkbox').map((checkbox) => requireTestValue(checkbox.closest('label'), "checkbox.closest('label')").textContent);
    expect(labels().slice(0, 3).join(' ')).toContain('Toyota Corolla');
    expect(labels().slice(0, 3).join(' ')).toContain('Ford Ranger');
    expect(labels()[3]).toContain('Toyota Hilux');
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();

    const unchecked = screen.getAllByRole<HTMLInputElement>('checkbox').find((checkbox) => !checkbox.checked);
    fireEvent.click(requireTestValue(unchecked, "unchecked"));
    expect(labels().slice(0, 3).join(' ')).toContain('Toyota Corolla');
    expect(labels().slice(0, 3).join(' ')).toContain('Ford Ranger');
    expect(labels()[3]).toContain('Toyota Hilux');
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();
  });

  it('muestra el botón de limpiar filtros únicamente cuando no hay resultados tras una búsqueda con filtros', () => {
    const onResetFilters = vi.fn();
    render(
      <CarouselSelectionTab
        searchQuery="Inexistente"
        onSearchChange={() => {}}
        onlySelected={false}
        onOnlySelectedChange={() => {}}
        sortBy="price_desc"
        onSortChange={() => {}}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
        loading={false}
        filteredAutos={[]}
        selectedCars={[]}
        onToggleCar={() => {}}
      />
    );

    expect(screen.getByText(/no se encontraron vehículos con los filtros aplicados/i)).toBeDefined();
    const resetEmptyBtn = screen.getByRole('button', { name: /limpiar filtros de búsqueda/i });
    expect(resetEmptyBtn).toBeDefined();
    fireEvent.click(resetEmptyBtn);
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it('permite guardar la configuración cuando se tienen al menos 3 vehículos seleccionados', async () => {
    mockUpdateCarouselConfig.mockResolvedValueOnce({ ok: true });

    renderAdminCarousel();

    // Click en Guardar (desktop)
    const saveButtons = screen.getAllByRole('button', { name: /guardar/i });
    fireEvent.click(saveButtons[saveButtons.length - 1]);

    await waitFor(() => {
      expect(mockUpdateCarouselConfig).toHaveBeenCalled();
      expect(screen.getByText(/Carrusel actualizado correctamente/i)).toBeDefined();
    });
    expect(localStorage.getItem('centronea_hero_cars')).toBeNull();
  });

  it('permite guardar desde la cabecera móvil (botón sticky visible en mobile)', async () => {
    mockUpdateCarouselConfig.mockResolvedValueOnce({ ok: true });

    const { container } = renderAdminCarousel();

    // Localizar la cabecera móvil con clase sm:hidden sticky
    const mobileHeader = container.querySelector('header.admin-page-heading');
    assertTestValue(mobileHeader, "mobileHeader");
    expect(mobileHeader).not.toBeNull();
    expect(mobileHeader.querySelector('.admin-page-toolbar')).not.toBeNull();

    // Botón Guardar en mobile
    const mobileSaveBtn = mobileHeader.querySelector('.admin-dashboard-page-actions .admin-tool-action');
    assertTestValue(mobileSaveBtn, "mobileSaveBtn");
    expect(mobileSaveBtn).not.toBeNull();
    expect(mobileSaveBtn.textContent).toContain('Guardar');

    fireEvent.click(mobileSaveBtn);

    await waitFor(() => {
      expect(mockUpdateCarouselConfig).toHaveBeenCalled();
      expect(screen.getByText(/Carrusel actualizado correctamente/i)).toBeDefined();
    });
  });

  it('mantiene un único botón Guardar en la cabecera', () => {
    const { container } = renderAdminCarousel();
    expect(container.querySelector('.admin-save-bar')).toBeNull();
    expect(screen.getAllByRole('button', { name: /^guardar$/i })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /guardar cambios/i })).toBeNull();
  });

  it('rechaza guardar si hay menos de 3 vehículos seleccionados y muestra advertencia', async () => {
    renderAdminCarousel();

    // Deseleccionar un vehículo haciendo click en su checkbox (pasa de 3 a 2 seleccionados)
    const checkboxes = screen.getAllByRole<HTMLInputElement>('checkbox');
    const checkedBoxes = checkboxes.filter((cb) => cb.checked);
    if (checkedBoxes.length > 0) {
      fireEvent.click(checkedBoxes[0]);
    }

    // Intentar guardar
    const saveButtons = screen.getAllByRole('button', { name: /guardar/i });
    fireEvent.click(saveButtons[0]);

    // No debe llamar a updateCarouselConfig
    expect(mockUpdateCarouselConfig).not.toHaveBeenCalled();

    // Debe mostrar mensaje de error / advertencia
    expect(screen.getByText(/Debes seleccionar al menos 3 vehículos/i)).toBeDefined();
  });

  it('maneja errores de red de forma resiliente si updateCarouselConfig falla sin dejar la UI bloqueada', async () => {
    mockUpdateCarouselConfig.mockRejectedValueOnce(new Error('Fallo de red'));

    renderAdminCarousel();

    const saveButtons = screen.getAllByRole('button', { name: /guardar/i });
    fireEvent.click(saveButtons[saveButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText(/Ocurrió un error al guardar la configuración del carrusel/i)).toBeDefined();
    });

    // La UI no debe quedar en estado de loading infinito (los botones no deben estar bloqueados)
    const activeSaveBtn = screen.getByRole('button', { name: /^guardar$/i });
    expect(activeSaveBtn.getAttribute('disabled')).toBeNull();
  });

  it('no contiene placeholders con ejemplos (Regla 1 estricta)', () => {
    renderAdminCarousel();

    const inputs = screen.getAllByRole('textbox');
    for (const input of inputs) {
      const placeholder = input.getAttribute('placeholder') || '';
      expect(placeholder).not.toMatch(/ej:/i);
      expect(placeholder).not.toMatch(/ejemplo/i);
    }
  });

  it('despliega los filtros con un menú consistente y conserva precio descendente por defecto', () => {
    const { container } = renderAdminCarousel();
    expect(screen.queryByRole('button', { name: 'Ordenar vehículos: Mayor precio' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
    const order = screen.getByRole('button', { name: 'Ordenar vehículos: Mayor precio' });
    fireEvent.click(order);
    expect(screen.getByRole('menuitemradio', { name: 'Mayor precio' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(4);
    fireEvent.click(order);
    expect(screen.getByRole('button', { name: /marcados/i })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar filtros' }));
    expect(screen.queryByRole('button', { name: 'Ordenar vehículos: Mayor precio' })).toBeNull();

    // Las pestañas superiores poseen flex-1 para equilibrarse en móviles
    const tabButtons = container.querySelectorAll('div.border-b button');
    for (const btn of tabButtons) {
      expect(btn.className).toContain('flex-1');
    }
  });

  it('detecta cambios sin guardar y abre el modal de confirmación al intentar volver', async () => {
    mockUpdateCarouselConfig.mockResolvedValue({ ok: true });
    renderAdminCarousel();

    // Al inicio, sin cambios, hacer click en volver debe navegar directamente
    const volverButtons = screen.getAllByRole('button', { name: /volver/i });
    fireEvent.click(volverButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    // Modificar la selección agregando un cuarto auto
    const checkboxes = screen.getAllByRole<HTMLInputElement>('checkbox');
    const uncheckedBox = checkboxes.find((cb) => !cb.checked);
    expect(uncheckedBox).toBeDefined();
    fireEvent.click(requireTestValue(uncheckedBox, "uncheckedBox"));

    // El aviso visual se oculta en Carrusel, pero la protección de salida sigue activa.
    expect(screen.queryByText(/cambios sin guardar/i)).toBeNull();

    // Intentar volver ahora debe abrir el modal compacto
    fireEvent.click(volverButtons[0]);
    expect(screen.getByRole('button', { name: /salir sin guardar/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /continuar editando/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /guardar y salir/i })).toBeDefined();

    // Botón Continuar editando cierra el modal
    const continueBtn = screen.getByRole('button', { name: /continuar editando/i });
    fireEvent.click(continueBtn);
    expect(screen.queryByRole('button', { name: /salir sin guardar/i })).toBeNull();

    // Reabrir modal y hacer click en Salir sin guardar
    fireEvent.click(volverButtons[0]);
    const discardBtn = screen.getByRole('button', { name: /salir sin guardar/i });
    fireEvent.click(discardBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');
  });

  it('permite guardar y salir directamente desde el modal de cambios sin guardar', async () => {
    mockUpdateCarouselConfig.mockResolvedValueOnce({ ok: true });
    renderAdminCarousel();

    // Modificar selección
    const checkboxes = screen.getAllByRole<HTMLInputElement>('checkbox');
    const uncheckedBox = checkboxes.find((cb) => !cb.checked);
    fireEvent.click(requireTestValue(uncheckedBox, "uncheckedBox"));

    // Click en volver abre modal
    const volverButtons = screen.getAllByRole('button', { name: /volver/i });
    fireEvent.click(volverButtons[0]);

    // Click en Guardar y salir
    const saveAndExitBtn = screen.getByRole('button', { name: /guardar y salir/i });
    fireEvent.click(saveAndExitBtn);

    await waitFor(() => {
      expect(mockUpdateCarouselConfig).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/admin');
    });
  });

  it('permite alternar entre las 4 franjas horarias y definir autos personalizados sin opción de restablecer automático', async () => {
    mockUpdateCarouselConfig.mockResolvedValueOnce({ ok: true });
    renderAdminCarousel();

    // Comprobar que los 4 botones de ciclos existen y muestran formato x/5
    expect(screen.getByRole('button', { name: /ciclo 0/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /ciclo 1/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /ciclo 2/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /ciclo 3/i })).toBeDefined();

    // Cambiar a Ciclo 1
    const ciclo1Btn = screen.getByRole('button', { name: /ciclo 1/i });
    fireEvent.click(ciclo1Btn);

    // No debe tener párrafos explicativos sobrecargados
    expect(screen.queryByText(/Selección base requerida/i)).toBeNull();
    expect(screen.queryByText(/Modo automático activo/i)).toBeNull();

    // NO debe existir la opción de restablecer a automático
    expect(screen.queryByRole('button', { name: /restablecer a automático/i })).toBeNull();
  });

  it('navega a la vista previa y conserva los controles de prueba dentro de la pestaña', () => {
    renderAdminCarousel();

    // Comprobar que en la cabecera ya NO existe el botón ¿Cómo funciona?
    expect(screen.queryByRole('button', { name: /¿cómo funciona/i })).toBeNull();

    // Navegar a la pestaña de Ayuda desde la barra de pestañas
    const helpTabBtn = screen.getByRole('button', { name: /vista previa/i });
    fireEvent.click(helpTabBtn);

    // Verificar contenido de la sección de ayuda (no es un diálogo modal flotante)
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(/Modo de Prueba \(Forzar Ciclo en Pantalla\):/i)).toBeDefined();
    expect(screen.getByText(/Rotación de 24 Horas \(4 Franjas\)/i)).toBeDefined();
    expect(screen.getByText(/Nunca aparece a la madrugada/i)).toBeDefined();

    // Modo de prueba interactivo dentro de la pestaña de ayuda
    const cicloButtons = screen.getAllByRole('button', { name: /ciclo 2/i });
    fireEvent.click(cicloButtons[cicloButtons.length - 1]);
    expect(screen.getByText(/Forzando Ciclo 2/i)).toBeDefined();
  });

  it('aplica exclusión mutua entre ciclos: autos de otros ciclos aparecen con tono oscuro, deshabilitados y con etiqueta de ciclo', () => {
    const onToggleCar = vi.fn();
    render(
      <CarouselSelectionTab
        activeSlot={1}
        cyclesCars={{
          0: [sampleAutos[0]], // sampleAutos[0] (Corolla) en Ciclo 0
          1: [],
          2: [sampleAutos[1]], // sampleAutos[1] (Ranger) en Ciclo 2
          3: [],
        }}
        searchQuery=""
        onSearchChange={() => {}}
        onlySelected={false}
        onOnlySelectedChange={() => {}}
        sortBy="price_desc"
        onSortChange={() => {}}
        onResetFilters={() => {}}
        hasActiveFilters={false}
        loading={false}
        filteredAutos={sampleAutos}
        selectedCars={[]}
        onToggleCar={onToggleCar}
      />
    );

    const corollaCheckbox = screen.getByLabelText<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>(/Toyota Corolla/i);
    expect(corollaCheckbox.disabled).toBe(true);
    const corollaLabel = corollaCheckbox.closest('label');
    assertTestValue(corollaLabel, "corollaLabel");
    expect(corollaLabel.textContent).toContain('Ciclo 0');
    expect(corollaLabel.className).toContain('bg-slate-200/70');
    expect(corollaLabel.className).toContain('cursor-not-allowed');

    const rangerCheckbox = screen.getByLabelText<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>(/Ford Ranger/i);
    expect(rangerCheckbox.disabled).toBe(true);
    const rangerLabel = rangerCheckbox.closest('label');
    assertTestValue(rangerLabel, "rangerLabel");
    expect(rangerLabel.textContent).toContain('Ciclo 2');
    expect(rangerLabel.className).toContain('bg-slate-200/70');

    const amarokCheckbox = screen.getByLabelText<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>(/Volkswagen Amarok/i);
    expect(amarokCheckbox.disabled).toBe(false);

    // Intentar hacer click en el auto asignado a otro ciclo no dispara onToggleCar
    fireEvent.click(corollaCheckbox);
    expect(onToggleCar).not.toHaveBeenCalled();
  });

  it('en AdminCarousel no permite marcar un auto en un ciclo si ya está en otro ciclo', () => {
    renderAdminCarousel();

    // Cambiar a Ciclo 1
    const ciclo1Btn = screen.getByRole('button', { name: /ciclo 1/i });
    fireEvent.click(ciclo1Btn);

    // Intentar marcar sampleAutos[0] (Toyota Corolla) que ya está en Ciclo 0
    const corollaCheckbox = screen.getByLabelText<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>(/Toyota Corolla/i);
    expect(corollaCheckbox.disabled).toBe(true);

    // El contador de Ciclo 1 debe permanecer en 0/5
    expect(ciclo1Btn.textContent).toContain('0/5');
  });

  it('el botón redondo de limpiar filtros aparece dinámicamente y al clickearlo restablece los filtros', () => {
    const onResetFilters = vi.fn();
    const { rerender } = render(
      <CarouselSelectionTab
        activeSlot={0}
        cyclesCars={{ 0: [], 1: [], 2: [], 3: [] }}
        searchQuery=""
        onSearchChange={() => {}}
        onlySelected={false}
        onOnlySelectedChange={() => {}}
        sortBy="price_desc"
        onSortChange={() => {}}
        onResetFilters={onResetFilters}
        hasActiveFilters={false}
        loading={false}
        filteredAutos={sampleAutos}
        selectedCars={[]}
        onToggleCar={() => {}}
      />
    );

    // Sin filtros activos, no está el botón redondo de limpiar
    expect(screen.queryByRole('button', { name: /limpiar filtros/i })).toBeNull();

    // Al activar filtros (hasActiveFilters = true)
    rerender(
      <CarouselSelectionTab
        activeSlot={0}
        cyclesCars={{ 0: [], 1: [], 2: [], 3: [] }}
        searchQuery=""
        onSearchChange={() => {}}
        onlySelected={true}
        onOnlySelectedChange={() => {}}
        sortBy="price_desc"
        onSortChange={() => {}}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
        loading={false}
        filteredAutos={sampleAutos}
        selectedCars={[]}
        onToggleCar={() => {}}
      />
    );

    const resetBtn = screen.getByRole('button', { name: /limpiar filtros/i });
    expect(resetBtn).toBeDefined();
    fireEvent.click(resetBtn);
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it('las 3 secciones y pestañas cuentan con clases y distribución full responsive para móviles', () => {
    const { container } = renderAdminCarousel();

    // Pestañas de navegación con flex-1 y min-w-0 para adaptarse al ancho completo sin desbordar
    const tabButtons = container.querySelectorAll('div.border-b button');
    expect(tabButtons.length).toBe(3);
    for (const btn of tabButtons) {
      expect(btn.className).toContain('flex-1');
      expect(btn.className).toContain('min-w-0');
    }

    // La ayuda conserva el modo automático y los cuatro ciclos en su grilla responsive.
    const helpTabBtn = screen.getByRole('button', { name: /vista previa/i });
    fireEvent.click(helpTabBtn);

    const testGrid = container.querySelector('.admin-cycle-test-controls');
    assertTestValue(testGrid, "testGrid");
    expect(testGrid).not.toBeNull();
    const testButtons = testGrid.querySelectorAll('button');
    expect(testButtons.length).toBe(5);
  });
});

it('places cars assigned to other cycles last without moving the current selection or changing availability', () => {
  const onToggleCar = vi.fn();
  const { container, rerender } = render(<CarouselSelectionTab activeSlot={0} cyclesCars={{ 0: [sampleAutos[1]], 1: [sampleAutos[0]], 2: [sampleAutos[2]] }} filteredAutos={sampleAutos} selectedCars={[sampleAutos[1]]} onToggleCar={onToggleCar} onSearchChange={vi.fn()} onSortChange={vi.fn()} onResetFilters={vi.fn()} />);
  const rows = [...container.querySelectorAll('.admin-carousel-car')];
  expect(rows.map(row => requireTestValue(row.querySelector('img'), "row.querySelector('img')").alt)).toEqual(['Ford Ranger', 'Toyota Hilux', 'Toyota Corolla', 'Volkswagen Amarok']);
  expect(requireTestValue(rows[0].querySelector('input'), "rows[0].querySelector('input')").checked).toBe(true);
  expect(requireTestValue(rows[0].querySelector('input'), "rows[0].querySelector('input')").disabled).toBe(false);
  expect(requireTestValue(rows[2].querySelector('input'), "rows[2].querySelector('input')").disabled).toBe(true);
  expect(requireTestValue(rows[3].querySelector('input'), "rows[3].querySelector('input')").disabled).toBe(true);
  fireEvent.click(requireTestValue(rows[1].querySelector('input'), "rows[1].querySelector('input')"));
  expect(onToggleCar).toHaveBeenCalledWith(sampleAutos[3]);
  rerender(<CarouselSelectionTab activeSlot={1} cyclesCars={{ 0: [sampleAutos[1]], 1: [sampleAutos[0]] }} filteredAutos={sampleAutos} selectedCars={[sampleAutos[0]]} onSearchChange={vi.fn()} onSortChange={vi.fn()} onResetFilters={vi.fn()} onToggleCar={vi.fn()} />);
  expect(requireTestValue(container.querySelectorAll('.admin-carousel-car')[3].querySelector('img'), "container.querySelectorAll('.admin-carousel-car')[3].querySelector('img')").alt).toBe('Ford Ranger');
});
