/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import CentroAISittingRobot from '../../src/components/CentroAISittingRobot.jsx';

describe('CentroAISittingRobot Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders sitting robot and greets with default welcome when opened', () => {
    render(<CentroAISittingRobot isOpen={true} />);

    expect(screen.getByTitle(/CentroAI - Tu asesor virtual/i)).toBeDefined();
    expect(screen.getByText(/¡Hola! 👋 ¿En qué te ayudo hoy\?/i)).toBeDefined();
  });

  it('renders contextual greeting with active vehicle brand', () => {
    const activeCar = { marca: 'Toyota', modelo: 'Corolla' };

    render(<CentroAISittingRobot isOpen={true} activeCar={activeCar} />);

    expect(screen.getByText(/¡Hola! 👋 ¿Te ayudo con este Toyota\?/i)).toBeDefined();
  });

  it('handles click interaction by advancing phrases and showing speech bubble', () => {
    render(<CentroAISittingRobot isOpen={true} />);

    const robotElement = screen.getByTitle(/CentroAI - Tu asesor virtual/i);

    // Initial greeting appears
    expect(screen.getByText(/¡Hola!/i)).toBeDefined();

    // Fast-forward initial greeting timeout and framer motion transition
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    // Click robot to interact
    act(() => {
      fireEvent.click(robotElement);
    });

    // Check that one of the dealership phrases appears
    expect(screen.getByText(/¡Tomamos tu usado en parte de pago! 🔄/i)).toBeDefined();
  });

  it('displays listening state indicator when isListening is true', () => {
    render(<CentroAISittingRobot isOpen={true} isListening={true} />);

    // Fast forward to dismiss initial greeting
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.getByText(/¡Te escucho! 🎙️/i)).toBeDefined();
  });

  it('displays thinking intent when isThinking is true', () => {
    render(
      <CentroAISittingRobot
        isOpen={true}
        isThinking={true}
        lastQuery="¿Tienen Corolla?"
      />
    );

    // Fast forward to dismiss initial greeting
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.getByText(/Buscando/i)).toBeDefined();
  });

  it('prioriza el pensamiento inmediatamente aunque el saludo siga activo', () => {
    const { rerender } = render(<CentroAISittingRobot isOpen />);
    expect(screen.getByText(/¡Hola!/i)).toBeDefined();
    rerender(<CentroAISittingRobot isOpen isThinking lastQuery="¿Tienen Corolla?" />);
    expect(screen.getByText(/Buscando datos de Corolla/i)).toBeDefined();
    expect(screen.queryByText(/¡Hola!/i)).toBeNull();
    expect(document.querySelector('.cai-animated-scanner')).not.toBeNull();
  });
});
