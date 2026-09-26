/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChatWindow from '../../src/components/chat/ChatWindow.jsx';

vi.mock('../../src/lib/apiClient.js', () => ({
  chatApi: {
    streamChat: vi.fn(),
  },
}));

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
});
