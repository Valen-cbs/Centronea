/**
 * @vitest-environment happy-dom
 */
import React, { act } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SearchBar from '../../src/components/SearchBar.jsx';

// Mock useVoiceInput
let mockVoiceState = {
  isListening: false,
  isProcessing: false,
  isSupported: true,
  startListening: vi.fn(),
  stopListening: vi.fn(),
  cancelListening: vi.fn(),
};

let capturedUseVoiceInputOptions = null;

vi.mock('../../src/hooks/useVoiceInput.js', () => ({
  useVoiceInput: (options) => {
    capturedUseVoiceInputOptions = options;
    return mockVoiceState;
  },
}));

describe('SearchBar Voice UI - Sin Mención de IA', () => {
  it('no expone menciones de IA en botones, accesibilidad ni placeholders', () => {
    mockVoiceState = {
      isListening: false,
      isProcessing: false,
      isSupported: true,
      startListening: vi.fn(),
      stopListening: vi.fn(),
      cancelListening: vi.fn(),
    };

    render(<SearchBar enableVoice={true} />);

    // El botón debe decir "Buscar por voz" sin mencionar IA
    const voiceBtn = screen.getByRole('button', { name: 'Buscar por voz' });
    expect(voiceBtn).toBeDefined();
    expect(voiceBtn.getAttribute('title')).toBe('Buscar por voz');
    expect(screen.queryByLabelText(/con ia/i)).toBeNull();
  });

  it('muestra "Buscando..." durante el procesamiento sin aludir a IA', () => {
    mockVoiceState = {
      isListening: false,
      isProcessing: true,
      isSupported: true,
      startListening: vi.fn(),
      stopListening: vi.fn(),
      cancelListening: vi.fn(),
    };

    render(<SearchBar enableVoice={true} />);

    const input = screen.getByRole('textbox');
    expect(input.getAttribute('placeholder')).toBe('Buscando...');
    expect(screen.queryByPlaceholderText(/con ia/i)).toBeNull();
  });

  it('no ejecuta búsqueda inmediatamente al recibir texto de voz sino tras pausa natural (debounce)', () => {
    vi.useFakeTimers();
    try {
      const handleSearch = vi.fn();
      mockVoiceState = {
        isListening: true,
        isProcessing: false,
        isSupported: true,
        startListening: vi.fn(),
        stopListening: vi.fn(),
        cancelListening: vi.fn(),
      };

      render(<SearchBar enableVoice={true} onSearch={handleSearch} />);

      // Simular transcripción de la primera palabra
      act(() => {
        capturedUseVoiceInputOptions.onTranscript('Toyota');
      });

      const input = screen.getByRole('textbox');
      expect(input.value).toBe('Toyota');
      // No ejecuta la búsqueda aún
      expect(handleSearch).not.toHaveBeenCalled();

      // Avanzar un tiempo menor al debounce y decir la siguiente palabra
      act(() => {
        vi.advanceTimersByTime(500);
        capturedUseVoiceInputOptions.onTranscript('Toyota Corolla 2022');
      });

      expect(input.value).toBe('Toyota Corolla 2022');
      expect(handleSearch).not.toHaveBeenCalled();

      // Completar la pausa de silencio tras finalizar la oración
      act(() => {
        vi.advanceTimersByTime(1500);
      });

      expect(handleSearch).toHaveBeenCalledTimes(1);
      expect(handleSearch).toHaveBeenCalledWith('Toyota Corolla 2022');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ejecuta búsqueda inmediatamente al presionar el micrófono activo con texto dictado', () => {
    const handleSearch = vi.fn();
    const stopListeningMock = vi.fn();
    mockVoiceState = {
      isListening: true,
      isProcessing: false,
      isSupported: true,
      startListening: vi.fn(),
      stopListening: stopListeningMock,
      cancelListening: vi.fn(),
    };

    render(<SearchBar enableVoice={true} onSearch={handleSearch} />);

    act(() => {
      capturedUseVoiceInputOptions.onTranscript('Hilux 4x4');
    });

    const voiceBtn = screen.getByRole('button', { name: 'Detener dictado por voz' });
    fireEvent.click(voiceBtn);

    expect(stopListeningMock).toHaveBeenCalledWith(false);
    expect(handleSearch).toHaveBeenCalledWith('Hilux 4x4');
  });

  it('cancela la escucha con cancelListening al presionar el botón de limpiar', () => {
    const cancelListeningMock = vi.fn();
    mockVoiceState = {
      isListening: true,
      isProcessing: false,
      isSupported: true,
      startListening: vi.fn(),
      stopListening: vi.fn(),
      cancelListening: cancelListeningMock,
    };

    render(<SearchBar enableVoice={true} value="Toyota" />);

    const clearBtn = screen.getByRole('button', { name: 'Borrar búsqueda' });
    fireEvent.click(clearBtn);

    expect(cancelListeningMock).toHaveBeenCalled();
  });
});
