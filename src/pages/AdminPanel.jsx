import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminTable from '../components/admin/AdminTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import CarouselConfigModal from '../components/admin/CarouselConfigModal.jsx';
import DeleteCarModal from '../components/admin/DeleteCarModal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import LoadingGrid from '../components/LoadingGrid.jsx';
import { useAdminAuth } from '../hooks/useAdminAuth.js';
import { useAutos } from '../hooks/useAutos.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import { api } from '../lib/apiClient.js';

const ADMIN_PAGE_SIZE = 12;

export default function AdminPanel() {
  const navigate = useNavigate();
  const { session, logout } = useAdminAuth();
  const [adminSearch, setAdminSearch] = useState('');
  const [adminSortBy, setAdminSortBy] = useState('published_desc');
  const [adminPage, setAdminPage] = useState(1);
  const { autos, loading, saving, error, pagination, createAuto, updateAuto, deleteAuto } = useAutos({
    query: adminSearch,
    sortBy: adminSortBy,
    page: adminPage,
    pageSize: ADMIN_PAGE_SIZE,
    photos: 'all',
  });
  const [editingAuto, setEditingAuto] = useState(null);
  const [carToDelete, setCarToDelete] = useState(null);
  const [deletingAutoState, setDeletingAutoState] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [carouselModalOpen, setCarouselModalOpen] = useState(false);
  const [rateNotice, setRateNotice] = useState(null); // null | 'success' | 'error'
  const { usdToArsRate, refreshConfig } = useConfig();
  const [newRate, setNewRate] = useState('');
  const [updatingRate, setUpdatingRate] = useState(false);

  const handleUpdateRate = async (e) => {
    e.preventDefault();
    if (!newRate) return;
    setUpdatingRate(true);
    setRateNotice(null);
    try {
      await api.put('/api/config', { clave: 'usd_to_ars_rate', valor: newRate });
      await refreshConfig();
      setRateNotice('success');
      setTimeout(() => setConfigModalOpen(false), 1200);
    } catch {
      setRateNotice('error');
    } finally {
      setUpdatingRate(false);
    }
  };

  const welcomeName = useMemo(() => session?.username ?? 'Administrador', [session]);

  useEffect(() => {
    if (!loading && pagination.total > 0 && adminPage > pagination.totalPages) {
      setAdminPage(pagination.totalPages);
    }
  }, [adminPage, loading, pagination.total, pagination.totalPages]);

  const handleSubmit = async ({ id, values, existingPhotos, removedPhotos, newFiles }) => {
    if (id) {
      await updateAuto({ id, values, existingPhotos, removedPhotos, newFiles });
      setEditingAuto(null);
      return;
    }
    await createAuto({ values, newFiles });
    setAdminPage(1);
  };

  const handleSearch = useCallback((next) => { setAdminSearch(next); setAdminPage(1); }, []);
  const handleSortChange = useCallback((next) => { setAdminSortBy(next); setAdminPage(1); }, []);

  const handlePageChange = useCallback((nextPage) => {
    const target = Math.min(Math.max(nextPage, 1), pagination.totalPages);
    if (loading || target === adminPage) return;
    setAdminPage(target);
  }, [adminPage, loading, pagination.totalPages]);

  const handleDelete = (auto) => {
    setCarToDelete(auto);
  };

  const handleConfirmDelete = async () => {
    if (!carToDelete) return;
    setDeletingAutoState(true);
    try {
      await deleteAuto(carToDelete);
      if (autos.length === 1 && adminPage > 1) setAdminPage((p) => Math.max(1, p - 1));
      if (editingAuto?.id === carToDelete.id) setEditingAuto(null);
      setCarToDelete(null);
    } catch (err) {
      console.error('Error al eliminar vehículo:', err);
    } finally {
      setDeletingAutoState(false);
    }
  };

  return (
    <main className="section-shell space-y-8 py-10">
      <section className="glass-panel flex flex-col gap-5 px-6 py-7 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          {/* Hamburger menu */}
          <div className="relative mt-1">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex flex-col justify-center gap-1 rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-dm-800 transition-colors"
              title="Menú administrativo"
            >
              <span className="h-1 w-6 rounded bg-slate-950 dark:bg-white" />
              <span className="h-1 w-6 rounded bg-slate-950 dark:bg-white" />
              <span className="h-1 w-6 rounded bg-slate-950 dark:bg-white" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="absolute left-0 mt-2 z-50 w-52 rounded-2xl bg-white dark:bg-dm-950 py-2 shadow-xl ring-1 ring-slate-900/5 dark:ring-white/10">
                  <button
                    onClick={() => { setMenuOpen(false); navigate('/admin/report'); }}
                    className="block w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Ver Informe
                  </button>
                  <button
                    onClick={() => { setMenuOpen(false); setNewRate(String(usdToArsRate)); setRateNotice(null); setConfigModalOpen(true); }}
                    className="block w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Cotización del Dólar
                  </button>
                  <div className="my-1 border-t border-slate-100 dark:border-dm-800" />
                  <button
                    onClick={() => { setMenuOpen(false); setCarouselModalOpen(true); }}
                    className="block w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Configurar Carrusel
                  </button>
                </div>
              </>
            )}
          </div>

          <div>
            <span className="inline-flex rounded-full bg-slate-200 dark:bg-dm-800 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-800 dark:text-dm-300">
              Gestión privada
            </span>
            <h1 className="mt-4 font-['Fraunces'] text-4xl font-semibold text-slate-950 dark:text-white">
              Bienvenido, {welcomeName}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600 dark:text-dm-400">
              Desde aquí puedes crear, editar y eliminar vehículos, además de gestionar sus fotografias del catalogo.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => { logout(); navigate('/', { replace: true }); }}
          className="btn-secondary"
        >
          Cerrar sesión
        </button>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
          {error}
        </div>
      )}

      <AutoForm
        currentAuto={editingAuto}
        onCancel={() => setEditingAuto(null)}
        onSubmit={handleSubmit}
        saving={saving}
      />

      {loading ? (
        <LoadingGrid items={3} />
      ) : autos.length || adminSearch.trim() || pagination.total > 0 ? (
        <AdminTable
          autos={autos}
          onEdit={setEditingAuto}
          onDelete={handleDelete}
          saving={saving}
          searchValue={adminSearch}
          onSearch={handleSearch}
          sortBy={adminSortBy}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={handlePageChange}
        />
      ) : (
        <EmptyState
          title="Aún no hay autos publicados"
          description="Crea el primer vehículo desde el formulario superior para que aparezca en el catálogo público."
        />
      )}

      {/* ===== MODAL: Cotización del Dólar ===== */}
      {configModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !updatingRate && setConfigModalOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Actualizar Cotización</h3>
            <p className="text-sm text-slate-600 dark:text-dm-400 mb-4">
              La cotización actual es de{' '}
              <strong className="text-slate-900 dark:text-white">${usdToArsRate} ARS</strong>.{' '}
              Se usa para ordenar el catálogo por precio.
            </p>
            <form onSubmit={handleUpdateRate}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 dark:text-dm-300 mb-1">
                  Nueva Cotización (1 USD = X ARS)
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 py-2 text-sm text-slate-800 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20 disabled:opacity-60"
                  disabled={updatingRate}
                  autoFocus
                />
              </div>

              {rateNotice === 'success' && (
                <p className="mb-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                  ¡Cotización actualizada correctamente!
                </p>
              )}
              {rateNotice === 'error' && (
                <p className="mb-3 text-sm font-medium text-rose-600 dark:text-rose-400">
                  Hubo un error al actualizar. Intentá de nuevo.
                </p>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-100 dark:hover:bg-dm-800 transition disabled:opacity-60"
                  disabled={updatingRate}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 dark:bg-accent-500 px-4 py-2 text-sm font-semibold text-white dark:text-dm-950 hover:bg-slate-800 dark:hover:bg-accent-400 transition disabled:opacity-50"
                  disabled={updatingRate}
                >
                  {updatingRate ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== MODAL: Carrusel ===== */}
      {carouselModalOpen && (
        <CarouselConfigModal onClose={() => setCarouselModalOpen(false)} />
      )}

      {/* ===== MODAL: Confirmación de Eliminación ===== */}
      {carToDelete && (
        <DeleteCarModal
          car={carToDelete}
          isDeleting={deletingAutoState}
          onClose={() => !deletingAutoState && setCarToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </main>
  );
}
