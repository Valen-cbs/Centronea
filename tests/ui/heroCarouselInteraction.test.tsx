/**
 * @vitest-environment happy-dom
 */
import React, { type ReactNode } from 'react';
import { describe, it, expect } from 'vitest';
import { render as renderUI, screen, fireEvent } from '@testing-library/react';
import HeroSlide from '../../src/components/HeroSlide.jsx';

import { MemoryRouter, useLocation } from 'react-router-dom';
function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname}</output>; }
const render = (ui: ReactNode) => renderUI(<MemoryRouter>{ui}<Location /></MemoryRouter>);

describe('HeroSlide Gestures & Click Guard', () => {
  const sampleCar = {
    id: 'test-car-hero-1',
    marca: 'Ford',
    modelo: 'Ranger Raptor',
    anio: 2024,
    fotos: ['https://r2.centronea.com/autos/ranger.webp'],
  };

  it('navigates to car details when clicked without dragging', () => {
    render(<HeroSlide car={sampleCar} priority />);

    const slide = screen.getByRole('link');
    expect(slide).toBeDefined();

    fireEvent.pointerDown(slide, { clientX: 100, clientY: 100 });
    fireEvent.click(slide, { clientX: 100, clientY: 100, detail: 1 });

    expect(screen.getByTestId('location').textContent).toBe('/auto/test-car-hero-1');
  });

  it('does NOT navigate to car details when dragging horizontally (dist > 8px)', () => {
    render(<HeroSlide car={sampleCar} priority />);

    const slide = screen.getByRole('link');

    fireEvent.pointerDown(slide, { clientX: 100, clientY: 100 });
    // User dragged 50px horizontally to swipe carousel slide
    fireEvent.click(slide, { clientX: 150, clientY: 100, detail: 1 });

    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('uses responsive thumbnail variants only for new uploads and preserves loading priority', () => {
    const original = 'https://images.centronea.com/autos/uploads/foto-11111111-2222-4333-8444-555555555555-full.webp';
    const { rerender } = render(<HeroSlide car={{ ...sampleCar, fotos: [original] }} priority />);
    const image = screen.getByAltText('Ford Ranger Raptor');
    expect(image.getAttribute('src')).toBe(original);
    expect(image.getAttribute('srcset')).toContain(original.replace('-full.', '-thumb.'));
    expect(image.getAttribute('loading')).toBe('eager');
    expect(image.getAttribute('fetchpriority')).toBe('high');

    rerender(<MemoryRouter><HeroSlide car={sampleCar} /></MemoryRouter>);
    expect(image.getAttribute('src')).toBe(sampleCar.fotos[0]);
    expect(image.hasAttribute('srcset')).toBe(false);
    expect(image.getAttribute('loading')).toBe('lazy');
  });
});
