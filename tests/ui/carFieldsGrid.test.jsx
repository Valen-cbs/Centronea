/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CarFieldsGrid from '../../src/components/admin/CarFieldsGrid.jsx';

describe('CarFieldsGrid Component (Real DOM & Accessibility)', () => {
  const defaultValues = {
    marca: 'Ford',
    modelo: 'Ranger',
    anio: '2023',
    kilometros: '15000',
    precio: '35000',
    precio_ars: '',
    estado: 'Usado',
    descripcion: '',
  };

  it('renders input fields with initial values', () => {
    render(<CarFieldsGrid values={defaultValues} errors={{}} onChange={vi.fn()} />);

    const marcaInput = screen.getByDisplayValue('Ford');
    const modeloInput = screen.getByDisplayValue('Ranger');
    const anioInput = screen.getByDisplayValue('2023');

    expect(marcaInput).toBeDefined();
    expect(modeloInput).toBeDefined();
    expect(anioInput).toBeDefined();
  });

  it('STRICT RULE: does NOT render any placeholder with examples in any input', () => {
    const { container } = render(<CarFieldsGrid values={{}} errors={{}} onChange={vi.fn()} />);
    const inputs = container.querySelectorAll('input, textarea');

    inputs.forEach((input) => {
      const placeholder = input.getAttribute('placeholder') || '';
      expect(placeholder).not.toMatch(/(?:ej:|ejemplo|toyota|corolla|2022|21000|0\s+si\s+es\s+nuevo)/i);
      // In fact, all vehicle inputs in CarFieldsGrid should have no placeholder at all
      expect(placeholder).toBe('');
    });
  });

  it('renders aria-invalid and error messages when validation errors are present', () => {
    const errors = {
      marca: 'La marca es obligatoria',
      precio: 'Debés ingresar un precio',
    };

    const { container } = render(
      <CarFieldsGrid values={{ ...defaultValues, marca: '', precio: '' }} errors={errors} onChange={vi.fn()} />
    );

    const marcaInput = container.querySelector('input[aria-invalid="true"]');
    expect(marcaInput).not.toBeNull();
    expect(screen.getByText('La marca es obligatoria')).toBeDefined();
    expect(screen.getByText('Debés ingresar un precio')).toBeDefined();
  });

  it('fires onChange callback when inputs change', () => {
    const onChange = vi.fn();
    render(<CarFieldsGrid values={defaultValues} errors={{}} onChange={onChange} />);

    const modeloInput = screen.getByDisplayValue('Ranger');
    fireEvent.change(modeloInput, { target: { value: 'Ranger Raptor' } });

    expect(onChange).toHaveBeenCalledWith('modelo', 'Ranger Raptor');
  });
});
