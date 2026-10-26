/** @vitest-environment happy-dom */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import AdminTable from '../../src/components/admin/AdminTable.jsx';
import AdminTrashTable from '../../src/components/admin/AdminTrashTable.jsx';

vi.mock('../../src/components/CarLightbox.jsx', () => ({ default: ({ photos, currentIndex, onNavigate, onClose }) => <div role="dialog" aria-label="Galería"><img src={photos[currentIndex]} alt="Foto actual" /><button onClick={() => onNavigate(currentIndex + 1)}>Siguiente</button><button onClick={onClose}>Cerrar</button></div> }));
const car = { id: 'car', marca: 'Toyota', modelo: 'Corolla', anio: 2023, fotos: ['/cover.webp', '/interior.webp'], kilometros: 20000, precio: 22000 };
describe('vehicle galleries across inventory states', () => {
  it.each(['published', 'sold', 'trash'])('opens every retained photo in %s without triggering mutations', async state => {
    const mutation = vi.fn();
    const { container } = render(state === 'trash' ? <AdminTrashTable autos={[car]} onRestore={mutation} onPermanentDelete={mutation} /> : <AdminTable autos={[car]} isSold={state === 'sold'} onEdit={mutation} onDelete={mutation} />);
    fireEvent.click(within(container.querySelector(state === 'trash' ? '.admin-trash-mobile' : '.admin-table-mobile')).getByRole('button', { name: 'Ver fotos de Toyota Corolla' }));
    const dialog = await screen.findByRole('dialog', { name: 'Galería' });
    expect(within(dialog).getByRole('img').getAttribute('src')).toBe('/cover.webp');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Siguiente' }));
    expect(within(dialog).getByRole('img').getAttribute('src')).toBe('/interior.webp');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mutation).not.toHaveBeenCalled();
  });
});
