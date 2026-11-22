/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ChatSuggestionsBar, { DEFAULT_SUGGESTIONS } from '../../src/components/chat/ChatSuggestionsBar.jsx';

describe('ChatSuggestionsBar Component', () => {
  it('exposes DEFAULT_SUGGESTIONS with at least 4 default prompts', () => {
    expect(DEFAULT_SUGGESTIONS.length).toBeGreaterThanOrEqual(4);
    expect(DEFAULT_SUGGESTIONS[0]).toHaveProperty('label');
    expect(DEFAULT_SUGGESTIONS[0]).toHaveProperty('prompt');
  });

  it('renders all default suggestions and triggers onSelect with prompt', () => {
    const onSelect = vi.fn();
    render(<ChatSuggestionsBar onSelect={onSelect} />);

    expect(screen.getByText('Consultas frecuentes:')).toBeDefined();
    expect(screen.getByText('Ver autos en stock')).toBeDefined();
    expect(screen.getByText('Opciones de financiación')).toBeDefined();

    const stockBtn = screen.getByText('Ver autos en stock').closest('button');
    fireEvent.click(stockBtn!);

    expect(onSelect).toHaveBeenCalledWith(DEFAULT_SUGGESTIONS[0].prompt);
  });

  it('returns null if suggestions list is empty', () => {
    const { container } = render(<ChatSuggestionsBar suggestions={[]} onSelect={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders contextual suggestions tailored to activeCar', () => {
    const onSelect = vi.fn();
    const activeCar = { id: 'car-1', marca: 'Toyota', modelo: 'Corolla' };
    render(<ChatSuggestionsBar activeCar={activeCar} onSelect={onSelect} />);

    expect(screen.getByText('Precio y financiación')).toBeDefined();
    expect(screen.getByText('Entregar usado en permuta')).toBeDefined();
    expect(screen.getByText('Coordinar visita para verlo')).toBeDefined();

    const btn = screen.getByText('Precio y financiación').closest('button');
    fireEvent.click(btn!);
    expect(onSelect).toHaveBeenCalledWith(
      expect.stringContaining('Toyota Corolla')
    );
  });
});
