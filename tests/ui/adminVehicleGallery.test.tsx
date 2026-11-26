/** @vitest-environment happy-dom */
import React from 'react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import AdminTable from '../../src/components/admin/AdminTable.jsx';
import AdminTrashTable from '../../src/components/admin/AdminTrashTable.jsx';
import AdminVehicleThumbnail from '../../src/components/admin/AdminVehicleThumbnail.jsx';
import AdminVehicleGallery from '../../src/components/admin/AdminVehicleGallery.jsx';
import type PhotoEditor from '../../src/components/admin/PhotoEditor.jsx';
import type CarLightbox from '../../src/components/CarLightbox.jsx';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import { adminWork } from '../../src/services/adminWork.js';
import type { AutoCatalogItem } from '../../src/types/domain.js';

const { savePhoto } = vi.hoisted(() => ({
  savePhoto: vi.fn<typeof import('../../src/services/vehicleCommands.js').commitCarPhoto>(),
}));
vi.mock('../../src/services/vehicleCommands.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/services/vehicleCommands.js')>(),
  commitCarPhoto: savePhoto,
}));
beforeEach(() => {
  sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token: crypto.randomUUID(), username: crypto.randomUUID() }));
  adminWork.syncSession();
});
vi.mock('../../src/components/admin/PhotoEditor.jsx', () => ({
  default: ({ onApply, onClose }: React.ComponentProps<typeof PhotoEditor>) => (
    <div role="dialog" aria-label="Editor">
      <button onClick={async () => {
        await onApply(new File(['crop'], 'crop.webp', { type: 'image/webp' }));
        onClose();
      }}>Guardar foto</button>
    </div>
  ),
}));
vi.mock('../../src/components/CarLightbox.jsx', () => ({
  default: ({ photos = [], currentIndex = 0, onNavigate, onClose, onEdit }: React.ComponentProps<typeof CarLightbox>) => (
    <div role="dialog" aria-label="Galería">
      <img src={photos[currentIndex]} alt="Foto actual" />
      <button onClick={() => onNavigate(currentIndex + 1)}>Siguiente</button>
      <button onClick={onClose}>Cerrar</button>
      <button onClick={() => onEdit?.(currentIndex)}>Editar foto</button>
    </div>
  ),
}));
const car = normalizeAutoRow({ id: 'car', marca: 'Toyota', modelo: 'Corolla', anio: 2023, fotos: ['/cover.webp', '/interior.webp'], kilometros: 20000, precio: 22000 });
describe('vehicle galleries across inventory states', () => {
  it.each(['published', 'sold', 'trash'])('opens every retained photo in %s without triggering mutations', async state => {
    const mutation = vi.fn();
    const { container } = render(state === 'trash' ? <AdminTrashTable autos={[car]} onRestore={mutation} onPermanentDelete={mutation} /> : <AdminTable autos={[car]} isSold={state === 'sold'} onEdit={mutation} onDelete={mutation} />);
    const mobileList = container.querySelector<HTMLElement>(state === 'trash' ? '.admin-trash-mobile' : '.admin-table-mobile');
    if (!mobileList) throw new Error('No se encontró el inventario móvil');
    fireEvent.click(within(mobileList).getByRole('button', { name: 'Ver fotos de Toyota Corolla' }));
    const dialog = screen.getByRole('dialog', { name: 'Galería' });
    expect(screen.queryByText('Abriendo fotos…')).toBeNull();
    expect(within(dialog).getByRole('img').getAttribute('src')).toBe('/cover.webp');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Siguiente' }));
    expect(within(dialog).getByRole('img').getAttribute('src')).toBe('/interior.webp');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mutation).not.toHaveBeenCalled();
  });
  it('muestra la foto guardada al instante y descarta esa copia cuando llega una revisión más nueva', async () => {
    savePhoto.mockResolvedValueOnce({ ok: true, version: '2', fotos: ['/cropped.webp', '/interior.webp'] });
    const { rerender } = render(<AdminVehicleThumbnail auto={{ ...car, revision: 'one' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver fotos de Toyota Corolla' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editar foto' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar foto' }));
    await waitFor(() => expect(screen.getByAltText('Foto actual').getAttribute('src')).toBe('/cropped.webp'));
    rerender(<AdminVehicleThumbnail auto={{ ...car, revision: 'two', fotos: ['/newer.webp', '/interior.webp'] }} />);
    expect(screen.getByAltText('Foto actual').getAttribute('src')).toBe('/newer.webp');
    expect(screen.getByAltText('Toyota Corolla').getAttribute('src')).toBe('/newer.webp');
  });
  it('keeps the gallery mounted when its row leaves the current page after saving', async () => {
    function Panel() {
      const [showRow, setShowRow] = React.useState(true);
      const [active, setActive] = React.useState<AutoCatalogItem | null>(null);
      return <>{showRow && <AdminVehicleThumbnail auto={car} onOpenPhotos={setActive} />}
        {active && <AdminVehicleGallery auto={active} onClose={() => setActive(null)} />}
        <button onClick={() => setShowRow(false)}>Actualizar página</button></>;
    }
    render(<Panel />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver fotos de Toyota Corolla' }));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar página' }));
    expect(screen.queryByRole('button', { name: 'Ver fotos de Toyota Corolla' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Galería' })).toBeDefined();
  });
});
