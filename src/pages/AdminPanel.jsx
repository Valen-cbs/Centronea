import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminHeader from '../components/admin/AdminHeader.jsx';
import AdminTable from '../components/admin/AdminTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import CarouselConfigModal from '../components/admin/CarouselConfigModal.jsx';
import DeleteCarModal from '../components/admin/DeleteCarModal.jsx';
import RateConfigModal from '../components/admin/RateConfigModal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import LoadingGrid from '../components/LoadingGrid.jsx';
import { useAdminAuth } from '../hooks/useAdminAuth.js';
import { useAdminAutos } from '../hooks/useAdminAutos.js';

const ADMIN_PAGE_SIZE = 12;

export default function AdminPanel() {
  const navigate = useNavigate();
  const { session, logout } = useAdminAuth();
  const [adminSearch, setAdminSearch] = useState('');
  const [adminSortBy, setAdminSortBy] = useState('published_desc');
  const [adminPage, setAdminPage] = useState(1);

  const { autos, loading, saving, error, pagination, createAuto, updateAuto, deleteAuto } = useAdminAutos({
    query: adminSearch,
    sortBy: adminSortBy,
    page: adminPage,
    pageSize: ADMIN_PAGE_SIZE,
  });

  const [editingAuto, setEditingAuto] = useState(null);
  const [carToDelete, setCarToDelete] = useState(null);
  const [deletingAutoState, setDeletingAutoState] = useState(false);

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [carouselModalOpen, setCarouselModalOpen] = useState(false);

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

  const handleSearch = useCallback((next) => {
    setAdminSearch(next);
    setAdminPage(1);
  }, []);

  const handleSortChange = useCallback((next) => {
    setAdminSortBy(next);
    setAdminPage(1);
  }, []);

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
      <AdminHeader
        welcomeName={welcomeName}
        onOpenReport={() => navigate('/admin/report')}
        onOpenRateConfig={() => setConfigModalOpen(true)}
        onOpenCarouselConfig={() => setCarouselModalOpen(true)}
        onLogout={() => {
          logout();
          navigate('/', { replace: true });
        }}
      />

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
        <RateConfigModal onClose={() => setConfigModalOpen(false)} />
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
