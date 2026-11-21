/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import type { useVoiceInput } from '../../src/hooks/useVoiceInput.js';
import type { requestCarDraft } from '../../src/services/carDraftService.js';

const { mockStartListening, mockStopListening, mockCancelListening, mockVoiceState, mockRequestCarDraft, mockConfig, mockUseVoiceInput } = vi.hoisted(() => ({
  mockConfig: { usdToArsRate: 1200 as number | null },
  mockStartListening: vi.fn(),
  mockStopListening: vi.fn(),
  mockCancelListening: vi.fn(),
  mockRequestCarDraft: vi.fn<typeof requestCarDraft>(),
  mockUseVoiceInput: vi.fn<(options: NonNullable<Parameters<typeof useVoiceInput>[0]>) => void>(),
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
  requestCarDraft: mockRequestCarDraft,
}));

// Mock del hook useVoiceInput para simular interacción directa
vi.mock('../../src/hooks/useVoiceInput.js', () => ({
  useVoiceInput: (options: NonNullable<Parameters<typeof useVoiceInput>[0]>) => {
    mockUseVoiceInput(options);
    return {
      ...mockVoiceState,
      startListening: mockStartListening,
      stopListening: mockStopListening,
      cancelListening: mockCancelListening,
    };
  },
}));

import AdminVoiceAssistant from '../../src/components/admin/AdminVoiceAssistant.jsx';

function deliverTranscript(text: string) {
  const callback = mockUseVoiceInput.mock.lastCall?.[0].onFinalTranscript;
  if (!callback) throw new Error('Falta el callback de transcripción final');
  act(() => { callback(text); });
}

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
    mockRequestCarDraft.mockResolvedValueOnce({ changes: {}, assistantMessage: '' });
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

  it('durante la grabación muestra feedback de micrófono y permite finalizar o cancelar', () => {
    mockVoiceState.isListening = true;
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    const activeBtn = screen.getByRole('button', { name: 'Finalizar dictado' });
    expect(screen.getByText('Grabando audio')).toBeDefined();
    expect(activeBtn).toBeDefined();

    expect(screen.getByText(/hablá con naturalidad/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Aplicar a la ficha' })).toBeNull();
    expect(mockUseVoiceInput.mock.lastCall?.[0]).toMatchObject({ transcriptionMode: 'recording' });

    // Contiene el botón para cancelar dictado
    const cancelBtn = screen.getByRole('button', { name: 'Cancelar dictado' });
    expect(cancelBtn).toBeDefined();

    fireEvent.click(activeBtn);
    expect(mockStopListening).toHaveBeenCalledWith();
    expect(mockRequestCarDraft).not.toHaveBeenCalled();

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

  it('muestra el texto final sin mover la página', () => {
    const onApplyDraft = vi.fn();

    const { container } = render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    const spokenText = 'Toyota Corolla año 2022 automático 35000 km 25000 dólares';
    deliverTranscript(spokenText);

    expect(screen.getByText(spokenText)).toBeDefined();
    expect(container.querySelector('.admin-voice-transcript')).not.toBeNull();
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
      assistantMessage: '',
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


  it('espera la confirmación antes de enviar el texto final a la ficha', async () => {
    mockRequestCarDraft.mockResolvedValueOnce({
      changes: { marca: 'Ford', modelo: 'Ranger', anio: 2023 },
      assistantMessage: '',
    });
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    deliverTranscript('Ford Ranger 2023');
    expect(mockRequestCarDraft).not.toHaveBeenCalled();
    expect(onApplyDraft).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar a la ficha' }));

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
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockRequestCarDraft.mockRejectedValueOnce(new Error('API Timeout'));
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    try {
      deliverTranscript('Toyota Hilux 2022');
      fireEvent.click(screen.getByRole('button', { name: 'Aplicar a la ficha' }));
      expect((await screen.findByRole('alert')).textContent).toBe('API Timeout');
      expect(screen.getByText('Toyota Hilux 2022')).toBeDefined();
      expect(onApplyDraft).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });

  it('permite al usuario activar el modo edición, modificar el texto dictado y enviar la corrección a la IA', async () => {
    mockRequestCarDraft.mockResolvedValueOnce({
      changes: { marca: 'Toyota', modelo: 'Yaris', anio: 2023 },
      assistantMessage: '',
    });
    const onApplyDraft = vi.fn();

    render(<AdminVoiceAssistant currentState={{}} onApplyDraft={onApplyDraft} />);

    deliverTranscript('Toyota Yaris 2022');

    // Activar edición mediante el botón de editar texto
    const editBtn = screen.getByRole('button', { name: 'Editar texto' });
    fireEvent.click(editBtn);

    // Debe mostrarse el input con el texto dictado
    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Editar transcripción' });
    expect(input.value).toBe('Toyota Yaris 2022');

    fireEvent.change(input, { target: { value: '' } });
    expect(input.isConnected).toBe(true);
    fireEvent.change(input, { target: { value: 'Toyota Yaris 2023' } });

    // Cargar los datos corregidos
    const loadBtn = screen.getByRole('button', { name: 'Aplicar a la ficha' });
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

