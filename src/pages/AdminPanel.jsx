import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminHeader from '../components/admin/AdminHeader.jsx';
import AdminTable from '../components/admin/AdminTable.jsx';
import AdminTrashTable from '../components/admin/AdminTrashTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import DeleteCarModal from '../components/admin/DeleteCarModal.jsx';
import EmptyTrashModal from '../components/admin/EmptyTrashModal.jsx';
import RateConfigModal from '../components/admin/RateConfigModal.jsx';
import AgentPromptModal from '../components/admin/AgentPromptModal.jsx';
import { Trash2 } from 'lucide-react';
import EmptyState from '../components/EmptyState.jsx';
import LoadingGrid from '../components/LoadingGrid.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { useAdminAuth } from '../hooks/useAdminAuth.js';
import { useAdminAutos } from '../hooks/useAdminAutos.js';

const ADMIN_PAGE_SIZE = 12;

export default function AdminPanel() {
  const navigate = useNavigate();
  const { session, logout } = useAdminAuth();
  const [adminView, setAdminView] = useState('catalog'); // 'catalog' | 'trash'
  const [adminSearch, setAdminSearch] = useState('');
  const [adminEstado, setAdminEstado] = useState('Todos');
  const [adminSortBy, setAdminSortBy] = useState('published_desc');
  const [adminPage, setAdminPage] = useState(1);

  const { autos, loading, saving, error, pagination, createAuto, updateAuto, deleteAuto, restoreAuto, emptyTrash } = useAdminAutos({
    query: adminSearch,
    estado: adminEstado,
    sortBy: adminSortBy,
    page: adminPage,
    pageSize: ADMIN_PAGE_SIZE,
    trash: adminView === 'trash' ? 'only' : 'exclude',
  });

  const formRef = useRef(null);
  const [editingAuto, setEditingAuto] = useState(null);
  const [carToDelete, setCarToDelete] = useState(null);
  const [deletingAutoState, setDeletingAutoState] = useState(false);
  const [emptyTrashModalOpen, setEmptyTrashModalOpen] = useState(false);
  const [emptyingTrashState, setEmptyingTrashState] = useState(false);
  const { showToast } = useToast();

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [agentModalOpen, setAgentModalOpen] = useState(false);

  const welcomeName = useMemo(() => session?.username ?? 'Administrador', [session]);

  useEffect(() => {
    if (!loading && pagination.total > 0 && adminPage > pagination.totalPages) {
      setAdminPage(pagination.totalPages);
    }
  }, [adminPage, loading, pagination.total, pagination.totalPages]);

  const handleEdit = useCallback((auto) => {
    setEditingAuto(auto);
    // Desplazamiento preciso hacia el formulario compensando la cabecera fija sin abrir teclado
    requestAnimationFrame(() => {
      if (formRef.current) {
        const top = formRef.current.getBoundingClientRect().top + window.scrollY - 88;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    });
  }, []);

  const handleSubmit = async ({ id, values, existingPhotos, removedPhotos, newFiles }) => {
    try {
      if (id) {
        await updateAuto({ id, values, existingPhotos, removedPhotos, newFiles });
        setEditingAuto(null);
        showToast('Cambios guardados correctamente', 'success');
        return;
      }
      await createAuto({ values, newFiles });
      setAdminPage(1);
      showToast('Auto cargado correctamente', 'success');
    } catch (err) {
      showToast(err.message || 'Error al guardar el vehículo.', 'error');
      throw err;
    }
  };

  const handleSearch = useCallback((next) => {
    setAdminSearch(next);
    setAdminPage(1);
  }, []);

  const handleEstadoChange = useCallback((nextEstado) => {
    setAdminEstado(nextEstado);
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

  const handleViewChange = useCallback((nextView) => {
    setAdminView(nextView);
    setAdminPage(1);
    setAdminSearch('');
    setAdminEstado('Todos');
  }, []);

  const handleDelete = (auto) => {
    setCarToDelete(auto);
  };

  const handleConfirmDelete = async () => {
    if (!carToDelete) return;
    setDeletingAutoState(true);
    const isPermanent = adminView === 'trash';
    try {
      await deleteAuto(carToDelete);
      if (autos.length === 1 && adminPage > 1) setAdminPage((p) => Math.max(1, p - 1));
      if (editingAuto?.id === carToDelete.id) setEditingAuto(null);
      setCarToDelete(null);
      showToast(
        isPermanent ? 'Vehículo eliminado definitivamente' : 'Vehículo eliminado correctamente',
        'success',
        isPermanent ? 3200 : 5000,
        isPermanent
          ? null
          : {
              label: 'Ver papelera',
              onClick: () => handleViewChange('trash'),
            }
      );
    } catch (err) {
      console.error('Error al eliminar vehículo:', err);
      showToast('Error al eliminar el vehículo.', 'error');
    } finally {
      setDeletingAutoState(false);
    }
  };

  const handleRestore = async (auto) => {
    try {
      await restoreAuto(auto);
      if (autos.length === 1 && adminPage > 1) setAdminPage((p) => Math.max(1, p - 1));
      showToast('Vehículo restaurado correctamente', 'success');
    } catch (err) {
      console.error('Error al restaurar vehículo:', err);
      showToast('Error al restaurar el vehículo.', 'error');
    }
  };

  const handleConfirmEmptyTrash = async () => {
    setEmptyingTrashState(true);
    try {
      await emptyTrash();
      setEmptyTrashModalOpen(false);
      setAdminPage(1);
      showToast('Papelera vaciada correctamente', 'success');
    } catch (err) {
      console.error('Error al vaciar papelera:', err);
      showToast('Error al vaciar la papelera.', 'error');
    } finally {
      setEmptyingTrashState(false);
    }
  };

  return (
    <main className="section-shell space-y-3.5 sm:space-y-6 lg:space-y-8 py-3.5 sm:py-7 lg:py-10">
      <AdminHeader
        welcomeName={welcomeName}
        onOpenReport={() => navigate('/admin/report')}
        onOpenRateConfig={() => setConfigModalOpen(true)}
        onOpenAgentConfig={() => navigate('/admin/asesor')}
        onOpenCarouselConfig={() => navigate('/admin/carrusel')}
        onLogout={() => {
          logout('/');
        }}
      />

      {error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
          {error}
        </div>
      )}

      {adminView === 'catalog' && (
        <div ref={formRef} className="scroll-mt-28">
          <AutoForm
            currentAuto={editingAuto}
            onCancel={() => setEditingAuto(null)}
            onSubmit={handleSubmit}
            saving={saving}
          />
        </div>
      )}

      {adminView === 'trash' ? (
        loading ? (
          <LoadingGrid items={3} />
        ) : (
          <AdminTrashTable
            autos={autos}
            onRestore={handleRestore}
            onPermanentDelete={handleDelete}
            onEmptyTrash={() => setEmptyTrashModalOpen(true)}
            onBack={() => handleViewChange('catalog')}
            saving={saving}
            pagination={pagination}
            onPageChange={handlePageChange}
          />
        )
      ) : loading ? (
        <LoadingGrid items={3} />
      ) : autos.length || adminSearch.trim() || adminEstado !== 'Todos' || pagination.total > 0 ? (
        <AdminTable
          autos={autos}
          onEdit={handleEdit}
          onDelete={handleDelete}
          saving={saving}
          searchValue={adminSearch}
          onSearch={handleSearch}
          estado={adminEstado}
          onEstadoChange={handleEstadoChange}
          sortBy={adminSortBy}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={handlePageChange}
          onOpenTrash={() => handleViewChange('trash')}
        />
      ) : (
        <div className="glass-panel p-4 sm:p-8 flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">Autos publicados</h2>
            <button
              type="button"
              onClick={() => handleViewChange('trash')}
              className="inline-flex items-center justify-center h-8 w-8 sm:h-8.5 sm:w-8.5 rounded-xl text-slate-500 hover:text-rose-600 dark:text-dm-400 dark:hover:text-rose-400 bg-slate-100/80 hover:bg-rose-50 dark:bg-dm-800/80 dark:hover:bg-rose-500/10 border border-slate-200/80 dark:border-dm-700/80 hover:border-rose-200 dark:hover:border-rose-500/30 transition-all cursor-pointer touch-manipulation shrink-0"
              title="Papelera de reciclaje"
              aria-label="Papelera de reciclaje"
            >
              <Trash2 className="h-4 w-4 stroke-[1.8]" />
            </button>
          </div>
          <EmptyState
            title="Aún no hay autos publicados"
            description="Crea el primer vehículo desde el formulario superior para que aparezca en el catálogo público."
          />
        </div>
      )}

      {/* ===== MODAL: Cotización del Dólar ===== */}
      {configModalOpen && (
        <RateConfigModal onClose={() => setConfigModalOpen(false)} />
      )}

      {/* ===== MODAL: Asesor Virtual (IA) ===== */}
      {agentModalOpen && (
        <AgentPromptModal
          onClose={() => setAgentModalOpen(false)}
        />
      )}

      {/* ===== MODAL: Confirmación de Eliminación ===== */}
      {carToDelete && (
        <DeleteCarModal
          car={carToDelete}
          isDeleting={deletingAutoState}
          isPermanent={adminView === 'trash'}
          onClose={() => !deletingAutoState && setCarToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* ===== MODAL: Confirmación de Vaciar Papelera ===== */}
      {emptyTrashModalOpen && (
        <EmptyTrashModal
          count={pagination?.total ?? autos.length}
          isDeleting={emptyingTrashState}
          onClose={() => !emptyingTrashState && setEmptyTrashModalOpen(false)}
          onConfirm={handleConfirmEmptyTrash}
        />
      )}
    </main>
  );
}
