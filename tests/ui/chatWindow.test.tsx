/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import type { PropsWithChildren } from 'react';
import { describe, it, assert, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChatWindow from '../../src/components/chat/ChatWindow.jsx';
import { chatApi } from '../../src/lib/apiClient.js';
import { AudioRecorder } from '../../src/services/audio/audioRecorder.js';

vi.mock('../../src/lib/apiClient.js', () => ({
  chatApi: {
    streamChat: vi.fn(),
  },
}));

// Estos tests verifican estados del chat. Happy DOM rechaza animaciones WAAPI
// canceladas por las transiciones; la animación real se verifica en el navegador.
vi.mock('framer-motion', async () => {
  const { createElement, forwardRef } = await import('react');
  const components = new Map();
  const motionProps = new Set(['initial', 'animate', 'exit', 'transition', 'whileHover', 'whileTap', 'layout', 'layoutDependency']);
  return {
    AnimatePresence: ({ children }: PropsWithChildren) => children,
    useReducedMotion: () => false,
    motion: new Proxy({}, { get(_, tag) {
      if (typeof tag !== 'string') return undefined;
      if (!components.has(tag)) components.set(tag, forwardRef((props, ref) => createElement(tag, {
        ...Object.fromEntries(Object.entries(props).filter(([name]) => !motionProps.has(name))), ref,
      })));
      return components.get(tag);
    } }),
  };
});

describe('ChatWindow Component (Integration with active car context)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it('renders standard greeting and default suggestions when on home page', () => {
    const onClose = vi.fn();

    render(
      <MemoryRouter initialEntries={['/']}>
        <ChatWindow isOpen={true} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'CentroAI' })).toBeDefined();
    expect(
      screen.getByText(/¿En qué vehículo o consulta te puedo orientar hoy\?/i)
    ).toBeDefined();
    expect(screen.getByText('Ver autos en stock')).toBeDefined();
  });

  it('renders contextual greeting and vehicle-specific suggestions when on /auto/:id', () => {
    const onClose = vi.fn();
    const carState = {
      auto: {
        id: 'honda-civic-1',
        marca: 'Honda',
        modelo: 'Civic',
        anio: 2021,
        precio_usd: 19500,
      },
    };

    render(
      <MemoryRouter initialEntries={[{ pathname: '/auto/honda-civic-1', state: carState }]}>
        <ChatWindow isOpen={true} onClose={onClose} />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Honda Civic 2021/i)
    ).toBeDefined();
    expect(screen.getByText('Precio y financiación')).toBeDefined();
    expect(screen.getByText('Entregar usado en permuta')).toBeDefined();
  });

  it('conserva la misma conversación y el borrador al ampliar y restaurar', () => {
    render(<MemoryRouter><ChatWindow isOpen onClose={vi.fn()} /></MemoryRouter>);
    const conversation = screen.getByRole('region', { name: 'Conversación con CentroAI' });
    const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Mensaje para CentroAI' });
    fireEvent.change(input, { target: { value: 'Quiero consultar por un auto' } });

    fireEvent.click(screen.getByRole('button', { name: 'Agrandar pantalla' }));
    expect(screen.getByRole('region', { name: 'Conversación con CentroAI' })).toBe(conversation);
    expect(conversation.dataset.expanded).toBe('true');
    expect(input.value).toBe('Quiero consultar por un auto');

    fireEvent.click(screen.getByRole('button', { name: 'Restaurar tamaño normal' }));
    expect(screen.getByRole('region', { name: 'Conversación con CentroAI' })).toBe(conversation);
    expect(conversation.dataset.expanded).toBe('false');
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Mensaje para CentroAI' })).toBe(input);
    expect(input.value).toBe('Quiero consultar por un auto');
  });

  it('triggers onClose when close button is clicked', () => {
    const onClose = vi.fn();

    render(
      <MemoryRouter initialEntries={['/']}>
        <ChatWindow isOpen={true} onClose={onClose} />
      </MemoryRouter>
    );

    const closeBtn = screen.getByRole('button', { name: /cerrar chat/i });
    fireEvent.click(closeBtn);

    expect(onClose).toHaveBeenCalled();
  });

  it.each(['button', 'external'])('cancels microphone capture when closed through %s', async method => {
    vi.spyOn(AudioRecorder, 'isSupported').mockReturnValue(true);
    vi.spyOn(AudioRecorder.prototype, 'start').mockResolvedValue(null);
    const cancel = vi.spyOn(AudioRecorder.prototype, 'cancel');
    const onClose = vi.fn();
    const view = render(<MemoryRouter><ChatWindow isOpen onClose={onClose} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /dictar mensaje|micrófono|grabar/i }));
    await act(async () => {});
    cancel.mockClear();
    if (method === 'button') fireEvent.click(screen.getByRole('button', { name: /cerrar chat/i }));
    view.rerender(<MemoryRouter><ChatWindow isOpen={false} onClose={onClose} /></MemoryRouter>);
    expect(cancel).toHaveBeenCalledOnce();
    expect(screen.queryByRole('heading', { name: 'CentroAI' })).toBeNull();
  });

  it('muestra el estado de escritura hasta recibir el primer texto del streaming', async () => {
    let controller: ReadableStreamDefaultController<Uint8Array<ArrayBuffer>> | undefined;
    const body = new ReadableStream<Uint8Array<ArrayBuffer>>({ start(value) { controller = value; } });
    vi.mocked(chatApi.streamChat).mockResolvedValueOnce(new Response(body));
    const { unmount } = render(<MemoryRouter><ChatWindow isOpen onClose={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByText('Ver autos en stock'));
    expect(screen.getByText('CentroAI está escribiendo')).toBeDefined();
    expect(screen.getByRole('status')).toBeDefined();
    await act(async () => {
      assert.isDefined(controller);
      controller.enqueue(new TextEncoder().encode('Tenemos varios autos disponibles.'));
    });
    await waitFor(() => expect(screen.queryByText('CentroAI está escribiendo')).toBeNull());
    expect(await screen.findByText('Tenemos varios autos disponibles.')).toBeDefined();
    expect(screen.queryByRole('status')).toBeNull();
    unmount();
  });
});
