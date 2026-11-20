/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

const { mockStartListening, mockStopListening, mockCancelListening, mockVoiceState, mockRequestCarDraft, mockConfig } = vi.hoisted(() => ({
  mockConfig: { usdToArsRate: 1200 },
  mockStartListening: vi.fn(),
  mockStopListening: vi.fn(),
  mockCancelListening: vi.fn(),
  mockRequestCarDraft: vi.fn(),
  mockVoiceState: {
    isListening: false,
    isProcessing: false,
    isSupported: true,
    errorMessage: '',
  },
}));

// Mock del ConfigContext para usdToArsRate
vi.mock('../../src/contexts/ConfigContext.jsx', () => ({
  useConfig: () => mockConfig,
}));

// Mock del servicio de borrador de autos
vi.mock('../../src/services/carDraftService.js', () => ({
  requestCarDraft: (...args) => mockRequestCarDraft(...args),
}));

// Mock del hook useVoiceInput para simular interacción directa
vi.mock('../../src/hooks/useVoiceInput.js', () => ({
  useVoiceInput: (options) => {
    AdminVoiceAssistant._lastVoiceOptions = options;
    return {
      ...mockVoiceState,
      startListening: mockStartListening,
      stopListening: mockStopListening,
      cancelListening: mockCancelListening,
    };
  },
}));

import AdminVoiceAssistant from '../../src/components/admin/AdminVoiceAssistant.jsx';

describe('AdminVoiceAssistant - Botón Inteligente de Carga por Voz', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConfig.usdToArsRate = 1200;
    mockVoiceState.isListening = false;
    mockVoiceState.isProcessing = false;
    mockVoiceState.isSupported = true;
    mockVoiceState.errorMessage = '';
    mockStopListening.mockImplementation(() => {
      mockVoiceState.isListening = false;
    });
    mockCancelListening.mockImplementation(() => {
      mockVoiceState.isListening = false;
      mockVoiceState.isProcessing = false;
    });
  });

  it('renderiza directamente el botón sin desplegables ni popovers', () => {
    const onApplyDraft = vi.fn();
    const { container } = render(
      <AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />
    );

    // Debe existir un único botón principal de carga por voz
    const voiceButton = screen.getByRole('button', { name: /cargar con voz/i });
    expect(voiceButton).toBeDefined();

    // NO debe existir ningún menú emergente o contenedor desplegable tipo popover
    expect(container.querySelector('.z-40')).toBeNull();
    expect(container.querySelector('.backdrop-blur-xl')).toBeNull();
    expect(screen.queryByTitle(/cerrar/i)).toBeNull();
  });

  it('does not invent an exchange rate before the central config is available', async () => {
    mockConfig.usdToArsRate = null;
    mockRequestCarDraft.mockResolvedValueOnce({ changes: {} });
    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /escribir orden para la ia/i }));
    fireEvent.change(screen.getByPlaceholderText(/escribí los cambios/i), { target: { value: 'Convertí el precio a dólares' } });
    fireEvent.click(screen.getByRole('button', { name: /cargar orden/i }));
    await waitFor(() => expect(mockRequestCarDraft).toHaveBeenCalledWith(expect.objectContaining({ rate: null }), expect.any(Object)));
  });

  it('al hacer clic en idle, activa directamente la escucha de audio', () => {
    const onApplyDraft = vi.fn();
    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    const voiceButton = screen.getByRole('button', { name: /cargar con voz/i });
    fireEvent.click(voiceButton);

    expect(mockStartListening).toHaveBeenCalledWith('');
  });

  it('cuando está escuchando (isListening=true), muestra feedback en tiempo real y botones para cargar o cancelar', () => {
    mockVoiceState.isListening = true;
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    // El botón inteligente muestra texto de escucha activa
    const activeBtn = screen.getByRole('button', { name: 'Cargar' });
    expect(screen.getByText('Micrófono activo')).toBeDefined();
    expect(activeBtn).toBeDefined();

    // Muestra la barra con sugerencia inicial o transcripción en tiempo real
    expect(screen.getByText(/hablá con naturalidad/i)).toBeDefined();

    // Contiene el botón directo para cargar datos
    const loadBtn = screen.getByRole('button', { name: /cargar/i });
    expect(loadBtn).toBeDefined();

    // Contiene el botón para cancelar dictado
    const cancelBtn = screen.getByRole('button', { name: 'Cancelar dictado' });
    expect(cancelBtn).toBeDefined();

    // Al pulsar el botón de escucha, detiene la grabación para enviar
    fireEvent.click(activeBtn);
    expect(mockStopListening).toHaveBeenCalled();

    // Al pulsar cancelar dictado, cancela la escucha
    fireEvent.click(cancelBtn);
    expect(mockCancelListening).toHaveBeenCalled();
  });

  it('cuando está procesando con IA, muestra indicador y botón "Detener" (patrón CentroAI)', () => {
    mockVoiceState.isProcessing = true;
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    // Muestra indicador de procesamiento
    expect(screen.getByText(/transcribiendo audio|completando ficha/i)).toBeDefined();

    // Muestra el botón de Detener real
    const stopBtn = screen.getByRole('button', { name: /detener/i });
    expect(stopBtn).toBeDefined();

    // Al hacer clic en Detener, cancela la escucha y restablece la interfaz
    fireEvent.click(stopBtn);
    expect(mockCancelListening).toHaveBeenCalled();
  });

  it('actualiza el ticker en tiempo real al recibir transcripción manteniendo renglón único sin auto-scroll vertical', () => {
    mockVoiceState.isListening = true;
    const onApplyDraft = vi.fn();

    const { container } = render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    // Simular transcripción progresiva en tiempo real
    const spokenText = 'Toyota Corolla año 2022 automático 35000 km 25000 dólares';
    act(() => {
      AdminVoiceAssistant._lastVoiceOptions.onTranscript(spokenText);
    });

    // Debe mostrar la transcripción actualizada
    expect(screen.getByText(/Toyota Corolla año 2022/i)).toBeDefined();

    // El contenedor debe ser un ticker de una sola línea (whitespace-nowrap y overflow-hidden)
    const ticker = container.querySelector('.admin-voice-transcript');
    expect(ticker).not.toBeNull();

    // Comprobar que window.scrollY sigue inalterado en 0
    expect(window.scrollY).toBe(0);
  });

  it('muestra feedback "Navegador no compatible" si isSupported es falso y no inicia la escucha', () => {
    mockVoiceState.isSupported = false;
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    const voiceButton = screen.getByRole('button', { name: /cargar con voz/i });
    fireEvent.click(voiceButton);

    expect(mockStartListening).not.toHaveBeenCalled();
    expect(screen.getByText(/Navegador no compatible/i)).toBeDefined();
  });

  it('muestra feedback con el error descriptivo si se produce un error en useVoiceInput', () => {
    mockVoiceState.errorMessage = 'Permiso de micrófono denegado';
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    expect(screen.getByText(/Permiso de micrófono denegado/i)).toBeDefined();
  });

  it('permite alternar al modo de escritura manual y enviar instrucciones de texto a la IA', async () => {
    mockRequestCarDraft.mockResolvedValueOnce({
      changes: { precio: 22000 },
    });
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    // Clic en el botón de escribir orden para la IA
    const manualBtn = screen.getByRole('button', { name: /escribir orden para la ia/i });
    fireEvent.click(manualBtn);

    // Escribir en el input
    const input = screen.getByPlaceholderText(/escribí los cambios/i);
    fireEvent.change(input, { target: { value: 'Bajar precio a 22000' } });

    // Cargar orden
    const submitBtn = screen.getByRole('button', { name: /cargar orden/i });
    fireEvent.click(submitBtn);

    expect(mockRequestCarDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Bajar precio a 22000',
      }),
      expect.any(Object)
    );

    await waitFor(() => {
      expect(onApplyDraft).toHaveBeenCalledWith({ precio: 22000 });
    });
  });


  it('al pulsar Cargar con transcripción vacía mientras escucha, solicita detener escucha para procesar audio nativo', () => {
    mockVoiceState.isListening = true;
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    const loadBtn = screen.getByRole('button', { name: /cargar/i });
    fireEvent.click(loadBtn);

    expect(mockStopListening).toHaveBeenCalledWith(true);
  });

  it('al cargar mientras escucha detiene la captura y procesa la transcripción final de la IA', async () => {
    mockVoiceState.isListening = true;
    mockRequestCarDraft.mockResolvedValueOnce({
      changes: { marca: 'Ford', modelo: 'Ranger', anio: 2023 },
    });
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    act(() => {
      AdminVoiceAssistant._lastVoiceOptions.onTranscript('Ford Ranger 2023');
    });

    const loadBtn = screen.getByRole('button', { name: /cargar/i });
    fireEvent.click(loadBtn);

    // No se envía el texto parcial: primero se cierra la grabación para que la IA transcriba.
    expect(mockStopListening).toHaveBeenCalledWith(true);
    expect(mockRequestCarDraft).not.toHaveBeenCalled();

    // La transcripción final llega con autoSend = true.
    await act(async () => {
      await AdminVoiceAssistant._lastVoiceOptions.onTranscript('Ford Ranger 2023', true);
    });

    expect(mockRequestCarDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Ford Ranger 2023',
        rate: 1200,
      }),
      expect.any(Object)
    );

    await waitFor(() => {
      expect(onApplyDraft).toHaveBeenCalledWith({
        marca: 'Ford',
        modelo: 'Ranger',
        anio: 2023,
      });
    });
  });

  it('muestra el motivo cuando la IA falla, sin romper la interfaz ni bloquear', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockVoiceState.isListening = true;
    mockRequestCarDraft.mockRejectedValueOnce(new Error('API Timeout'));
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    act(() => {
      AdminVoiceAssistant._lastVoiceOptions.onTranscript('Toyota Hilux 2022');
    });

    const loadBtn = screen.getByRole('button', { name: /cargar/i });
    fireEvent.click(loadBtn);
    expect(mockStopListening).toHaveBeenCalledWith(true);

    await act(async () => {
      await AdminVoiceAssistant._lastVoiceOptions.onTranscript('Toyota Hilux 2022', true);
    });

    await waitFor(() => {
      expect(screen.getByText(/API Timeout/i)).toBeDefined();
    });
    expect(onApplyDraft).not.toHaveBeenCalled();
  });

  it('activa la máscara de degradado en el ticker cuando el texto desborda el ancho del contenedor', () => {
    mockVoiceState.isListening = true;
    const onApplyDraft = vi.fn();

    const { container } = render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    const ticker = container.querySelector('.admin-voice-transcript');
    expect(ticker).not.toBeNull();

    // Simular que el ancho del contenido (scrollWidth) supera el ancho visible (clientWidth)
    Object.defineProperty(ticker, 'scrollWidth', { value: 500, configurable: true });
    Object.defineProperty(ticker, 'clientWidth', { value: 200, configurable: true });

    act(() => {
      AdminVoiceAssistant._lastVoiceOptions.onTranscript('Una frase muy larga con muchos detalles técnicos del auto');
    });

    expect(ticker.textContent).toContain('Una frase muy larga');
    expect(window.scrollY).toBe(0);
  });

  it('permite al usuario activar el modo edición, modificar el texto dictado y enviar la corrección a la IA', async () => {
    mockVoiceState.isListening = true;
    mockRequestCarDraft.mockResolvedValueOnce({
      changes: { marca: 'Toyota', modelo: 'Yaris', anio: 2023 },
    });
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    act(() => {
      AdminVoiceAssistant._lastVoiceOptions.onTranscript('Toyota Yaris 2022');
    });

    // Activar edición mediante el botón de editar texto
    const editBtn = screen.getByRole('button', { name: 'Editar texto' });
    fireEvent.click(editBtn);

    // Debe mostrarse el input con el texto dictado
    const input = screen.getByRole('textbox');
    expect(input.value).toBe('Toyota Yaris 2022');

    // El usuario corrige el año a 2023 con el teclado
    fireEvent.change(input, { target: { value: 'Toyota Yaris 2023' } });

    // Cargar los datos corregidos
    const loadBtn = screen.getByRole('button', { name: /cargar/i });
    fireEvent.click(loadBtn);

    expect(mockRequestCarDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Toyota Yaris 2023',
      }),
      expect.any(Object)
    );

    await waitFor(() => {
      expect(onApplyDraft).toHaveBeenCalledWith({
        marca: 'Toyota',
        modelo: 'Yaris',
        anio: 2023,
      });
    });
  });
});

