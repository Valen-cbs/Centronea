/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import CarFieldsGrid from '../../src/components/admin/CarFieldsGrid.jsx';
import AdminTable from '../../src/components/admin/AdminTable.jsx';
import SearchBar from '../../src/components/SearchBar.jsx';
import SortSelect from '../../src/components/SortSelect.jsx';

describe('Admin Design Consistency & UI Invariants', () => {
  const rootDir = process.cwd();
  const indexCssPath = path.join(rootDir, 'src/index.css');
  const footerPath = path.join(rootDir, 'src/components/Footer.jsx');

  it('CarFieldsGrid aplica la clase admin-input en todos sus inputs y en el select de Estado', () => {
    const { container } = render(
      <CarFieldsGrid
        values={{ estado: 'Usado' }}
        errors={{}}
        onChange={vi.fn()}
      />
    );

    const inputs = container.querySelectorAll('input');
    expect(inputs.length).toBeGreaterThanOrEqual(5);
    inputs.forEach((input) => {
      expect(input.className).toContain('admin-input');
    });

    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    expect(select.className).toContain('admin-input');
    expect(select.className).toContain('appearance-none');
  });

  it('SearchBar con variant="admin" aplica la clase admin-input', () => {
    render(<SearchBar variant="admin" onSearch={vi.fn()} />);
    const input = screen.getByRole('textbox');
    expect(input.className).toContain('admin-input');
  });

  it('SortSelect con size="admin" aplica la clase admin-input', () => {
    const options = [
      { value: 'recientes', label: 'Más recientes' },
      { value: 'precio_desc', label: 'Mayor precio' },
    ];
    render(<SortSelect size="admin" options={options} value="recientes" onChange={vi.fn()} />);
    const select = screen.getByRole('combobox');
    expect(select.className).toContain('admin-input');
  });

  it('keeps the compact visible label synchronized with the accessible native select', () => {
    const options = [{ value: 'recent', label: 'Recientes' }, { value: 'price', label: 'Mayor precio' }];
    const onChange = vi.fn();
    const { container, rerender } = render(<SortSelect size="admin" options={options} value="recent" onChange={onChange} />);
    const select = screen.getByRole('combobox', { name: 'Ordenar resultados' });
    expect(container.querySelector('.admin-sort-display').textContent).toBe('Recientes');
    fireEvent.change(select, { target: { value: 'price' } });
    expect(onChange).toHaveBeenCalledWith('price');
    rerender(<SortSelect size="admin" options={options} value="price" onChange={onChange} />);
    expect(select.value).toBe('price');
    expect(container.querySelector('.admin-sort-display').textContent).toBe('Mayor precio');
    expect(container.querySelector('.admin-sort-display').getAttribute('aria-hidden')).toBe('true');
  });

  it('src/index.css mantiene controles admin de 40px y fuentes legibles sin alterar los filtros públicos', () => {
    const css = fs.readFileSync(indexCssPath, 'utf-8');

    // Exclusión de la regla de 16px en mobile
    expect(css).toMatch(/select:not\(\.admin-input\)/);
    expect(css).toMatch(/input\[type='text'\]:not\(\.admin-input\)/);

    // El catálogo mantiene sus métricas; el admin comparte 40px y consume su escala tipográfica.
    expect(css).toContain('.admin-input');
    expect(css).toMatch(/\.admin-input,[\s\S]*?font-size:\s*var\(--admin-input-font-size, 16px\)\s*!important/);
    expect(css).toMatch(/height:\s*38px\s*!important/);
    expect(css).toMatch(/font-size:\s*var\(--admin-input-font-size, 14px\)\s*!important/);
    expect(css).toMatch(/height:\s*40px\s*!important/);
  });

  it('src/index.css define alturas consistentes en botones .btn-primary y .btn-secondary', () => {
    const css = fs.readFileSync(indexCssPath, 'utf-8');

    expect(css).toMatch(/\.btn-primary\s*\{[^}]*h-\[38px\]\s+sm:h-10/);
    expect(css).toMatch(/\.btn-secondary\s*\{[^}]*h-\[38px\]\s+sm:h-10/);
  });

  it('REGLA ESTRICTA 2: src/components/Footer.jsx no fue modificado y preserva EMBED_MAP_URL', () => {
    const footerContent = fs.readFileSync(footerPath, 'utf-8');
    expect(footerContent).toContain('EMBED_MAP_URL');
  });

  it('AdminTable muestra el botón de la papelera con la indicación "Papelera" y accesibilidad correcta', () => {
    render(
      <AdminTable
        autos={[]}
        onOpenTrash={vi.fn()}
      />
    );
    const trashBtn = screen.getByRole('button', { name: 'Papelera' });
    expect(trashBtn).toBeDefined();
    expect(trashBtn.textContent).toContain('Papelera');
  });

  it('AdminTable muestra la indicación sobria de "X resultados" consistente con configurar carrusel', () => {
    render(
      <AdminTable
        autos={[{ id: '1', marca: 'Toyota', modelo: 'Corolla' }]}
        pagination={{ total: 54, page: 1, totalPages: 5, pageSize: 12 }}
      />
    );
    expect(screen.getByText('54 resultados')).toBeDefined();
    expect(screen.queryByText(/mostrando/i)).toBeNull();
  });

  it('AdminTable muestra el fallback "Sin foto" cuando un auto no tiene imágenes cargadas', () => {
    render(
      <AdminTable
        autos={[{ id: 'car-no-photo', marca: 'Toyota', modelo: 'Corolla', anio: 2023, fotos: [] }]}
      />
    );
    // Debe aparecer "Sin foto" tanto en la tarjeta móvil como en la fila de tabla
    const sinFotoBadges = screen.getAllByText('Sin foto');
    expect(sinFotoBadges.length).toBeGreaterThanOrEqual(1);
  });

  it('AdminTable deshabilita la paginación y los botones de acción cuando loading es true', () => {
    render(
      <AdminTable
        autos={[{ id: 'car-1', marca: 'Toyota', modelo: 'Corolla', anio: 2023 }]}
        loading={true}
        pagination={{ total: 24, page: 1, totalPages: 2, pageSize: 12 }}
      />
    );
    // Los botones de eliminar deben estar deshabilitados
    const deleteButtons = screen.getAllByRole('button', { name: 'Eliminar' });
    deleteButtons.forEach((btn) => {
      expect(btn.hasAttribute('disabled')).toBe(true);
    });

    // Los botones de paginación deben estar deshabilitados por loading
    const sigBtn = screen.getByRole('button', { name: 'Siguiente' });
    expect(sigBtn.hasAttribute('disabled')).toBe(true);
  });
});
