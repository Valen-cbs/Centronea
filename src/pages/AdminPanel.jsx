import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminTable from '../components/admin/AdminTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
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

  const [menuOpen, setMenuOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const { usdToArsRate, refreshConfig } = useConfig();
  const [newRate, setNewRate] = useState('');
  const [updatingRate, setUpdatingRate] = useState(false);

  const handleUpdateRate = async (e) => {
    e.preventDefault();
    if (!newRate) return;
    setUpdatingRate(true);
    try {
      await api.put('/api/config', { clave: 'usd_to_ars_rate', valor: newRate });
      await refreshConfig();
      setConfigModalOpen(false);
    } catch (err) {
      alert('Error actualizando la cotización.');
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
      await updateAuto({
        id,
        values,
        existingPhotos,
        removedPhotos,
        newFiles,
      });
      setEditingAuto(null);
      return;
    }

    await createAuto({
      values,
      newFiles,
    });
    setAdminPage(1);
  };

  const handleSearch = useCallback((nextSearch) => {
    setAdminSearch(nextSearch);
    setAdminPage(1);
  }, []);

  const handleSortChange = useCallback((nextSortBy) => {
    setAdminSortBy(nextSortBy);
    setAdminPage(1);
  }, []);

  const handlePageChange = useCallback(
    (nextPage) => {
      const targetPage = Math.min(Math.max(nextPage, 1), pagination.totalPages);

      if (loading || targetPage === adminPage) {
        return;
      }

      setAdminPage(targetPage);
    },
    [adminPage, loading, pagination.totalPages],
  );

  const handleDelete = async (auto) => {
    const confirmed = window.confirm(
      `¿Seguro que deseas eliminar ${auto.marca} ${auto.modelo} del catálogo?`,
    );

    if (!confirmed) {
      return;
    }

    await deleteAuto(auto);

    if (autos.length === 1 && adminPage > 1) {
      setAdminPage((currentPage) => Math.max(1, currentPage - 1));
    }

    if (editingAuto?.id === auto.id) {
      setEditingAuto(null);
    }
  };

  return (
    <main className="section-shell space-y-8 py-10">
      <section className="glass-panel flex flex-col gap-5 px-6 py-7 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="relative mt-1">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex flex-col justify-center gap-1 rounded-lg p-2 hover:bg-brand-50 transition-colors"
              title="Menú administrativo"
            >
              <span className="h-1 w-6 bg-slate-950 rounded"></span>
              <span className="h-1 w-6 bg-slate-950 rounded"></span>
              <span className="h-1 w-6 bg-slate-950 rounded"></span>
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="absolute left-0 mt-2 w-48 rounded-2xl bg-white py-2 shadow-xl ring-1 ring-slate-900/5 z-50">
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/admin/report');
                    }}
                    className="block w-full text-left px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-brand-900 transition-colors"
                  >
                    Ver Informe
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setNewRate(String(usdToArsRate));
                      setConfigModalOpen(true);
                    }}
                    className="block w-full text-left px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-brand-900 transition-colors"
                  >
                    Cotización del Dólar
                  </button>
                </div>
              </>
            )}
          </div>
          <div>
            <span className="inline-flex rounded-full bg-brand-100 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-brand-800">
              Gestión privada
            </span>
            <h1 className="mt-4 font-['Fraunces'] text-4xl font-semibold text-slate-950">
              Bienvenido, {welcomeName}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
              Desde aquí puedes crear, editar y eliminar vehículos, además de gestionar sus
              fotografias del catalogo.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/', { replace: true });
          }}
          className="btn-secondary"
        >
          Cerrar sesión
        </button>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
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

      {configModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !updatingRate && setConfigModalOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">Actualizar Cotización</h3>
            <p className="text-sm text-slate-600 mb-4">
              La cotización actual es de <strong>${usdToArsRate} ARS</strong>. 
              Este valor se usa para ordenar el catálogo correctamente cuando se busca por precio.
            </p>
            <form onSubmit={handleUpdateRate}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">Nueva Cotización (1 USD = X ARS)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  disabled={updatingRate}
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  disabled={updatingRate}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-900 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800 disabled:opacity-50"
                  disabled={updatingRate}
                >
                  {updatingRate ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
