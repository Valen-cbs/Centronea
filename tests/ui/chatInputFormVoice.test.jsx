/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ChatInputForm from '../../src/components/chat/ChatInputForm.jsx';

describe('ChatInputForm - Visibilidad y Control del Micrófono', () => {
  it('el botón de micrófono está siempre visible en la interfaz para el usuario', () => {
    render(
      <ChatInputForm
        input=""
        setInput={vi.fn()}
        isListening={false}
        isVoiceProcessing={false}
        isVoiceSupported={false}
        onSubmit={vi.fn()}
        onToggleVoice={vi.fn()}
      />
    );

    const micBtn = screen.getByRole('button', { name: /hablar por micrófono/i });
    expect(micBtn).toBeDefined();
    expect(screen.queryByRole('button', { name: /conversación en vivo/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Enviar mensaje' }).disabled).toBe(true);
  });

  it('al pulsar el botón de micrófono, dispara onToggleVoice', () => {
    const onToggleVoice = vi.fn();
    render(
      <ChatInputForm
        input=""
        setInput={vi.fn()}
        isListening={false}
        isVoiceProcessing={false}
        isVoiceSupported={true}
        onSubmit={vi.fn()}
        onToggleVoice={onToggleVoice}
      />
    );

    const micBtn = screen.getByRole('button', { name: /hablar por micrófono/i });
    fireEvent.click(micBtn);

    expect(onToggleVoice).toHaveBeenCalled();
  });

  it('muestra estado visual activo cuando isListening es true', () => {
    render(
      <ChatInputForm
        input=""
        setInput={vi.fn()}
        isListening={true}
        isVoiceProcessing={false}
        isVoiceSupported={true}
        onSubmit={vi.fn()}
        onToggleVoice={vi.fn()}
        onCancelVoice={vi.fn()}
      />
    );

    const activeBtn = screen.getByRole('button', { name: /tocá para enviar lo grabado/i });
    expect(activeBtn).toBeDefined();
    expect(screen.getByRole('button', { name: /cancelar y descartar audio/i })).toBeDefined();
  });
});
