/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PriceDisplay from '../../src/components/PriceDisplay.jsx';
import MileageDisplay from '../../src/components/MileageDisplay.jsx';

describe('PriceDisplay Component', () => {
  it('renders USD price formatted correctly when only USD is available', () => {
    render(<PriceDisplay precioUSD={15000} precioARS={null} />);
    expect(screen.getByText(/US\$\s*15\.000/)).toBeDefined();
  });

  it('renders ARS price formatted correctly when only ARS is available', () => {
    render(<PriceDisplay precioUSD={null} precioARS={25000000} />);
    expect(screen.getByText(/\$\s*25\.000\.000\s*ARS/)).toBeDefined();
  });

  it('renders both ARS (primary) and USD (secondary) when both are provided', () => {
    render(<PriceDisplay precioUSD={18000} precioARS={27000000} />);
    expect(screen.getByText(/\$\s*27\.000\.000\s*ARS/)).toBeDefined();
    expect(screen.getByText(/US\$\s*18\.000/)).toBeDefined();
  });

  it('renders "Consultar" when no price is provided', () => {
    render(<PriceDisplay precioUSD={null} precioARS={null} />);
    expect(screen.getByText('Consultar')).toBeDefined();
  });
});

describe('MileageDisplay Component', () => {
  it('renders formatted kilometers when a numeric value is given', () => {
    render(<MileageDisplay value={45000} estado="Usado" />);
    expect(screen.getByText(/45\.000\s*km/)).toBeDefined();
  });

  it('renders "0 km" when vehicle is "Nuevo" and value is nullish', () => {
    render(<MileageDisplay value={null} estado="Nuevo" />);
    expect(screen.getByText('0 km')).toBeDefined();
  });

  it('renders "Consultar" or custom fallback when vehicle is "Usado" and value is null', () => {
    render(<MileageDisplay value={null} estado="Usado" emptyLabel="A consultar" />);
    expect(screen.getByText('A consultar')).toBeDefined();
  });
});
