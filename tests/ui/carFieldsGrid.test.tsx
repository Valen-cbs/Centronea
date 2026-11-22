/**
 * @vitest-environment happy-dom
 */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createCarFormValues } from '../../src/lib/carFormState.js';
import CarFieldsGrid from '../../src/components/admin/CarFieldsGrid.jsx';

describe('CarFieldsGrid Component (Real DOM & Accessibility)', () => {
  const defaultValues = {
    ...createCarFormValues(null),
    marca: 'Ford',
    modelo: 'Ranger',
    anio: '2023',
    kilometros: '15000',
    precio: '35000',
    precio_ars: '',
    estado: 'Usado',
    descripcion: '',
  };

  it('marca kilometraje como obligatorio y permite cero', () => {
    render(<CarFieldsGrid values={{ ...defaultValues, kilometros: 0 }} onChange={vi.fn()} />);
    const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Kilómetros *' });
    expect(input.required).toBe(true);
    expect(input.min).toBe('0');
    expect(input.value).toBe('0');
  });

  it('renders input fields with initial values', () => {
    const { container } = render(<CarFieldsGrid values={defaultValues} errors={{}} onChange={vi.fn()} />);

    const marcaInput = screen.getByDisplayValue('Ford');
    const modeloInput = screen.getByDisplayValue('Ranger');
    const anioInput = screen.getByDisplayValue('2023');

    expect(screen.getByRole('textbox', { name: 'Marca *' })).toBe(marcaInput);
    expect(screen.getByRole('textbox', { name: 'Modelo y Versión *' })).toBe(modeloInput);
    expect(screen.getByRole('spinbutton', { name: 'Año *' })).toBe(anioInput);

    const fieldsGrid = container.querySelector('.grid');
    assertTestValue(fieldsGrid, "fieldsGrid");
    expect(fieldsGrid.className).toContain('2xl:grid-cols-5');
    expect(requireTestValue(container.querySelector('textarea')?.parentElement, "container.querySelector('textarea')?.parentElement").className).toContain('col-span-full');
  });

  it('STRICT RULE: does NOT render any placeholder with examples in any input', () => {
    const { container } = render(<CarFieldsGrid values={createCarFormValues(null)} errors={{}} onChange={vi.fn()} />);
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

  it('muestra y permite cambiar el tipo tanto en alta como en edición', () => {
    const onChange = vi.fn();
    render(<CarFieldsGrid values={{ ...defaultValues, tipo_vehiculo: 'camioneta' }} errors={{}} onChange={onChange} />);
    const typeSelect = screen.getByLabelText('Tipo de vehículo *');
    expect(typeSelect.textContent).toContain('Camioneta');
    fireEvent.click(typeSelect);
    fireEvent.click(screen.getByRole('option', { name: 'Utilitario' }));
    expect(onChange).toHaveBeenCalledWith('tipo_vehiculo', 'utilitario');
  });

  it('usa menús propios para las opciones fijas, permite elegir sin enviar y cancelar con Escape', () => {
    const onChange = vi.fn();
    const submit = vi.fn(event => event.preventDefault());
    const { container } = render(<form onSubmit={submit}><CarFieldsGrid values={defaultValues} onChange={onChange} /></form>);
    expect(container.querySelectorAll('select')).toHaveLength(0);
    for (const [field, label, choice, value] of [
      ['combustible', 'Combustible', 'Diésel', 'Diésel'],
      ['transmision', 'Transmisión', 'Automática (CVT)', 'Automática (CVT)'],
      ['estado', 'Estado *', 'Nuevo (0km)', 'Nuevo'],
    ]) {
      const trigger = screen.getByLabelText(label);
      fireEvent.click(trigger);
      fireEvent.click(screen.getByRole('option', { name: choice }));
      expect(onChange).toHaveBeenLastCalledWith(field, value);
      expect(screen.queryByRole('listbox')).toBeNull();
    }
    expect(submit).not.toHaveBeenCalled();
    onChange.mockClear();
    const fuel = screen.getByLabelText('Combustible');
    fireEvent.keyDown(fuel, { key: 'ArrowDown' });
    fireEvent.keyDown(fuel, { key: 'ArrowDown' });
    fireEvent.keyDown(fuel, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('combustible', 'Nafta');
    onChange.mockClear();
    fireEvent.click(fuel);
    fireEvent.keyDown(fuel, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('aplica padding izquierdo adecuado en los campos de precio (USD y ARS) para evitar solapamiento con el signo $ en PC y mobile', () => {
    render(<CarFieldsGrid values={{ ...defaultValues, precio_ars: '45000000' }} errors={{}} onChange={vi.fn()} />);

    const precioUsd = screen.getByDisplayValue('35000');
    expect(precioUsd.className).toContain('pl-8');
    expect(precioUsd.className).toContain('sm:pl-9');
    expect(precioUsd.className).not.toMatch(/\bsm:px-3\.5\b/);

    const precioArs = screen.getByDisplayValue('45000000');
    expect(precioArs.className).toContain('pl-8');
    expect(precioArs.className).toContain('sm:pl-9');
    expect(precioArs.className).not.toMatch(/\bsm:px-3\.5\b/);
  });

  it('bloquea el ingreso de las teclas "e", "E", "+" y "-" en los campos de precio (USD y ARS)', () => {
    render(<CarFieldsGrid values={{ ...defaultValues, precio_ars: '25000000' }} errors={{}} onChange={vi.fn()} />);

    const precioUsd = screen.getByDisplayValue('35000');
    const precioArs = screen.getByDisplayValue('25000000');

    // Tecla 'e' en USD
    const eventE = fireEvent.keyDown(precioUsd, { key: 'e', code: 'KeyE' });
    expect(eventE).toBe(false); // fireEvent devuelve false si se llamó preventDefault()

    // Tecla 'E' en USD
    const eventUpperE = fireEvent.keyDown(precioUsd, { key: 'E', code: 'KeyE' });
    expect(eventUpperE).toBe(false);

    // Tecla '+' y '-' en USD
    expect(fireEvent.keyDown(precioUsd, { key: '+', code: 'NumpadAdd' })).toBe(false);
    expect(fireEvent.keyDown(precioUsd, { key: '-', code: 'Minus' })).toBe(false);

    // Tecla 'e' en ARS
    const eventEArs = fireEvent.keyDown(precioArs, { key: 'e', code: 'KeyE' });
    expect(eventEArs).toBe(false);

    // Tecla normal (ej: '5') NO debe llamar a preventDefault()
    const event5 = fireEvent.keyDown(precioUsd, { key: '5', code: 'Digit5' });
    expect(event5).toBe(true);
  });

  it('limpia y sanitiza caracteres exponenciales al pegar contenido en los campos de precio', () => {
    const onChange = vi.fn();
    render(<CarFieldsGrid values={defaultValues} errors={{}} onChange={onChange} />);

    const precioUsd = screen.getByDisplayValue('35000');
    fireEvent.paste(precioUsd, {
      clipboardData: {
        getData: () => '25000e',
      },
    });

    expect(onChange).toHaveBeenCalledWith('precio', '25000');
  });

  it('asocia explícitamente las etiquetas de los campos con sus respectivos inputs mediante id y htmlFor', () => {
    const { container } = render(<CarFieldsGrid values={defaultValues} errors={{}} onChange={vi.fn()} />);
    const labels = container.querySelectorAll('label');

    expect(labels.length).toBeGreaterThan(0);
    labels.forEach((label) => {
      const htmlFor = label.getAttribute('for');
      expect(htmlFor).toBeTruthy();
      const input = container.querySelector(`#${htmlFor}`);
      expect(input).not.toBeNull();
    });
  });

  it('permite redimensionar el alto del campo de descripción con el control deslizante y el teclado', () => {
    render(<CarFieldsGrid values={defaultValues} errors={{}} onChange={vi.fn()} />);

    const resizeHandle = screen.getByRole('slider', { name: 'Cambiar alto de la descripción' });
    expect(resizeHandle).toBeDefined();
    expect(resizeHandle.getAttribute('aria-orientation')).toBe('vertical');
    expect(resizeHandle.getAttribute('aria-valuenow')).toBe('112');
    expect(resizeHandle.getAttribute('aria-valuemin')).toBe('96');

    // Aumentar alto con tecla ArrowUp (+16px)
    fireEvent.keyDown(resizeHandle, { key: 'ArrowUp' });
    expect(resizeHandle.getAttribute('aria-valuenow')).toBe('128');

    // Disminuir alto con tecla ArrowDown (-16px)
    fireEvent.keyDown(resizeHandle, { key: 'ArrowDown' });
    expect(resizeHandle.getAttribute('aria-valuenow')).toBe('112');

    // Redimensionar con Shift (+48px)
    fireEvent.keyDown(resizeHandle, { key: 'ArrowUp', shiftKey: true });
    expect(resizeHandle.getAttribute('aria-valuenow')).toBe('160');

    // No debe reducirse por debajo del mínimo (96px)
    fireEvent.keyDown(resizeHandle, { key: 'ArrowDown', shiftKey: true }); // 112
    fireEvent.keyDown(resizeHandle, { key: 'ArrowDown', shiftKey: true }); // clamped to 96
    expect(resizeHandle.getAttribute('aria-valuenow')).toBe('96');
  });

  it.each(['mouse', 'touch'])('agranda la descripción al arrastrar con %s y conserva el tamaño al editar', pointerType => {
    const onChange = vi.fn();
    const { rerender } = render(<CarFieldsGrid values={defaultValues} onChange={onChange} />);
    const textarea = screen.getByRole<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('textbox', { name: 'Descripción' });
    const handle = screen.getByRole('slider', { name: 'Cambiar alto de la descripción' });
    handle.setPointerCapture = vi.fn();
    handle.hasPointerCapture = vi.fn(() => true);
    handle.releasePointerCapture = vi.fn();
    vi.spyOn(textarea, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 0, 112));
    fireEvent.pointerDown(handle, { pointerId: 1, pointerType, button: 0, clientY: 200 });
    fireEvent.pointerMove(handle, { pointerId: 1, pointerType, clientY: 340 });
    expect(handle.getAttribute('aria-valuenow')).toBe('252');
    expect(textarea.style.getPropertyValue('--admin-description-height')).toBe('252px');
    fireEvent.pointerUp(handle, { pointerId: 1, pointerType });
    expect(handle.releasePointerCapture).toHaveBeenCalledWith(1);
    fireEvent.pointerMove(handle, { pointerId: 1, pointerType, clientY: 400 });
    expect(handle.getAttribute('aria-valuenow')).toBe('252');
    rerender(<CarFieldsGrid values={{ ...defaultValues, descripcion: 'Descripción actualizada' }} onChange={onChange} />);
    expect(textarea.value).toBe('Descripción actualizada');
    expect(textarea.style.getPropertyValue('--admin-description-height')).toBe('252px');
    expect(onChange).not.toHaveBeenCalled();
  });
});
