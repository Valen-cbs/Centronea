/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const { mockStartListening, mockStopListening, mockCancelListening, mockVoiceState } = vi.hoisted(() => ({
  mockStartListening: vi.fn(),
  mockStopListening: vi.fn(),
  mockCancelListening: vi.fn(),
  mockVoiceState: {
    isListening: false,
    isProcessing: false,
    isSupported: true,
    errorMessage: '',
  },
}));

// Mock del ConfigContext para usdToArsRate
vi.mock('../../src/contexts/ConfigContext.jsx', () => ({
  useConfig: () => ({ usdToArsRate: 1200 }),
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
    mockVoiceState.isListening = false;
    mockVoiceState.isProcessing = false;
    mockVoiceState.isSupported = true;
    mockVoiceState.errorMessage = '';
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
    const activeBtn = screen.getByRole('button', { name: /escuchando/i });
    expect(activeBtn).toBeDefined();

    // Muestra la barra con sugerencia inicial o transcripción en tiempo real
    expect(screen.getByText(/hablá ahora/i)).toBeDefined();

    // Contiene el botón directo para cargar datos
    const loadBtn = screen.getByRole('button', { name: /cargar/i });
    expect(loadBtn).toBeDefined();

    // Contiene el botón para cancelar dictado
    const cancelBtn = screen.getByTitle(/cancelar dictado/i);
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
    expect(screen.getByText(/procesando datos con ia/i)).toBeDefined();

    // Muestra el botón de Detener real
    const stopBtn = screen.getByRole('button', { name: /detener/i });
    expect(stopBtn).toBeDefined();

    // Al hacer clic en Detener, cancela la escucha y restablece la interfaz
    fireEvent.click(stopBtn);
    expect(mockCancelListening).toHaveBeenCalled();
  });
});
