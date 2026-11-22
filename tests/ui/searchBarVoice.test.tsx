/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import SearchBar from '../../src/components/SearchBar.jsx';
import type { useVoiceInput } from '../../src/hooks/useVoiceInput.js';

const { mockStartListening, mockStopListening, mockCancelListening, mockVoiceState, mockUseVoiceInput } = vi.hoisted(() => ({
  mockStartListening: vi.fn(),
  mockStopListening: vi.fn(),
  mockCancelListening: vi.fn(),
  mockUseVoiceInput: vi.fn<(options: Parameters<typeof useVoiceInput>[0]) => void>(),
  mockVoiceState: {
    isListening: false,
    isProcessing: false,
    isSupported: true,
    errorMessage: '',
  },
}));

vi.mock('../../src/hooks/useVoiceInput.js', () => ({
  useVoiceInput: (options: Parameters<typeof useVoiceInput>[0]) => {
    mockUseVoiceInput(options);
    return {
      ...mockVoiceState,
      startListening: mockStartListening,
      stopListening: mockStopListening,
      cancelListening: mockCancelListening,
    };
  },
}));

describe('SearchBar - Entrada por Voz', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVoiceState.isListening = false;
    mockVoiceState.isProcessing = false;
    mockVoiceState.isSupported = true;
    mockVoiceState.errorMessage = '';
  });

  it('renderiza botón de micrófono cuando enableVoice es true y está soportado', () => {
    render(<SearchBar value="" onSearch={vi.fn()} enableVoice={true} />);

    const voiceBtn = screen.getByRole('button', { name: /buscar por voz/i });
    expect(voiceBtn).toBeDefined();
  });

  it('inicia escucha de voz al pulsar el botón de micrófono', () => {
    render(<SearchBar value="" onSearch={vi.fn()} enableVoice={true} />);

    const voiceBtn = screen.getByRole('button', { name: /buscar por voz/i });
    fireEvent.click(voiceBtn);

    expect(mockStartListening).toHaveBeenCalledWith('');
  });

  it('muestra estado "Escuchando voz..." en el placeholder mientras graba', () => {
    mockVoiceState.isListening = true;
    render(<SearchBar value="" onSearch={vi.fn()} enableVoice={true} />);

    const input = screen.getByRole<HTMLInputElement>('textbox');
    expect(input.placeholder).toBe('Escuchando voz...');
  });

  it('muestra el mensaje de error en el placeholder si ocurre un fallo de voz', () => {
    mockVoiceState.errorMessage = 'Permiso de micrófono denegado';
    render(<SearchBar value="" onSearch={vi.fn()} enableVoice={true} />);

    const input = screen.getByRole<HTMLInputElement>('textbox');
    expect(input.placeholder).toBe('Permiso de micrófono denegado');
  });

  it('actualiza el valor de búsqueda al recibir transcripción de voz', () => {
    const onSearch = vi.fn();
    render(<SearchBar value="" onSearch={onSearch} enableVoice={true} />);

    const onTranscript = mockUseVoiceInput.mock.lastCall?.[0]?.onTranscript;
    if (!onTranscript) throw new Error('La búsqueda debe recibir la transcripción');
    act(() => { onTranscript('Toyota Corolla 2023'); });

    const input = screen.getByRole<HTMLInputElement>('textbox');
    expect(input.value).toBe('Toyota Corolla 2023');
  });
});
