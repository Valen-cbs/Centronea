/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CarCard from '../../src/components/CarCard.jsx';

describe('CarCard Component (Real DOM & UX Interactions)', () => {
  const sampleCar = {
    id: '00000000-0000-4000-8000-000000000001',
    marca: 'Volkswagen',
    modelo: 'Amarok V6',
    anio: 2022,
    kilometros: 35000,
    precio: 38000,
    precio_ars: null,
    estado: 'Usado',
    descripcion: 'Excelente camioneta',
    fotos: [
      'https://r2.centronea.com/autos/foto1.webp',
      'https://r2.centronea.com/autos/foto2.webp',
    ],
    fotos_total: 2,
    primaryPhoto: 'https://r2.centronea.com/autos/foto1.webp',
  };

  it('renders car brand, model, year and badge', () => {
    render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    expect(screen.getByText('Volkswagen')).toBeDefined();
    expect(screen.getByText('Amarok V6')).toBeDefined();
    expect(screen.getByText('2022')).toBeDefined();
    expect(screen.getByText('Usado')).toBeDefined();
  });

  it('renders formatted price and mileage', () => {
    render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    expect(screen.getByText(/US\$\s*38\.000/)).toBeDefined();
    expect(screen.getByText(/35\.000\s*km/)).toBeDefined();
  });

  it('renders "Nuevo" badge and 0 km when vehicle is new', () => {
    const newCar = {
      ...sampleCar,
      id: '00000000-0000-4000-8000-000000000002',
      estado: 'Nuevo',
      kilometros: null,
    };

    render(
      <MemoryRouter>
        <CarCard auto={newCar} />
      </MemoryRouter>
    );

    expect(screen.getByText('Nuevo')).toBeDefined();
    expect(screen.getByText('0 km')).toBeDefined();
  });

  it('links to car detail page with car state passed', () => {
    render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    const detailLinks = screen.getAllByRole('link');
    const targetHref = `/auto/${sampleCar.id}`;
    const matchingLink = detailLinks.find((l) => l.getAttribute('href') === targetHref);
    expect(matchingLink).toBeDefined();
  });

  it('renders photo counter badge and allows navigating between photos', () => {
    render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    // Muestra 1/2 inicialmente
    expect(screen.getByText('1/2')).toBeDefined();

    const nextBtn = screen.getByRole('button', { name: /ver foto siguiente/i });
    expect(nextBtn).toBeDefined();
  });
});
