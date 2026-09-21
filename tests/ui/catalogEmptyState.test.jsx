/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CatalogSection from '../../src/components/CatalogSection.jsx';

describe('CatalogSection - EmptyState UI', () => {
  it('muestra "No se encontraron vehículos", sin descripción adicional y botón "Limpiar filtros"', () => {
    const onResetFiltersMock = vi.fn();
    render(
      <CatalogSection
        filters={{ query: 'renault', estado: 'Todos', sortBy: 'price_desc' }}
        autos={[]}
        loading={false}
        error={null}
        pagination={{ page: 1, totalPages: 1, total: 0, hasMore: false }}
        onPageChange={vi.fn()}
        onResetFilters={onResetFiltersMock}
      />
    );

    // Título limpio
    expect(screen.getByRole('heading', { level: 3, name: 'No se encontraron vehículos' })).toBeDefined();

    // No debe haber texto de ayuda redundante
    expect(screen.queryByText(/probá ajustando los filtros/i)).toBeNull();
    expect(screen.queryByText(/ver catálogo completo/i)).toBeNull();

    // Botón directo "Limpiar filtros"
    const clearBtn = screen.getByRole('button', { name: /limpiar filtros/i });
    expect(clearBtn).toBeDefined();
    expect(clearBtn.textContent.trim()).toBe('Limpiar filtros');

    fireEvent.click(clearBtn);
    expect(onResetFiltersMock).toHaveBeenCalledTimes(1);
  });
});
