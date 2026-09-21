/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SearchBar from '../../src/components/SearchBar.jsx';

// Mock useVoiceInput
let mockVoiceState = {
  isListening: false,
  isProcessing: false,
  isSupported: true,
  startListening: vi.fn(),
  stopListening: vi.fn(),
};

vi.mock('../../src/hooks/useVoiceInput.js', () => ({
  useVoiceInput: () => mockVoiceState,
}));

describe('SearchBar Voice UI - Sin Mención de IA', () => {
  it('no expone menciones de IA en botones, accesibilidad ni placeholders', () => {
    mockVoiceState = {
      isListening: false,
      isProcessing: false,
      isSupported: true,
      startListening: vi.fn(),
      stopListening: vi.fn(),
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
    };

    render(<SearchBar enableVoice={true} />);

    const input = screen.getByRole('textbox');
    expect(input.getAttribute('placeholder')).toBe('Buscando...');
    expect(screen.queryByPlaceholderText(/con ia/i)).toBeNull();
  });
});
