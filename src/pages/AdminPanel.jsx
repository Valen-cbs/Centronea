import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminHeader from '../components/admin/AdminHeader.jsx';
import AdminTable from '../components/admin/AdminTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import AdminAICreator from '../components/admin/AdminAICreator.jsx';
import { Sparkles, Edit3 } from 'lucide-react';
import CarouselConfigModal from '../components/admin/CarouselConfigModal.jsx';
import DeleteCarModal from '../components/admin/DeleteCarModal.jsx';
import RateConfigModal from '../components/admin/RateConfigModal.jsx';
import AgentPromptModal from '../components/admin/AgentPromptModal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import LoadingGrid from '../components/LoadingGrid.jsx';
import Toast from '../components/Toast.jsx';
import { useAdminAuth } from '../hooks/useAdminAuth.js';
import { useAdminAutos } from '../hooks/useAdminAutos.js';

const ADMIN_PAGE_SIZE = 12;

export default function AdminPanel() {
  const navigate = useNavigate();
  const { session, logout } = useAdminAuth();
  const [adminSearch, setAdminSearch] = useState('');
  const [adminEstado, setAdminEstado] = useState('Todos');
  const [adminSortBy, setAdminSortBy] = useState('published_desc');
  const [adminPage, setAdminPage] = useState(1);

  const { autos, loading, saving, error, pagination, createAuto, updateAuto, deleteAuto } = useAdminAutos({
    query: adminSearch,
    estado: adminEstado,
    sortBy: adminSortBy,
    page: adminPage,
    pageSize: ADMIN_PAGE_SIZE,
  });

  const formRef = useRef(null);
  const [editingAuto, setEditingAuto] = useState(null);
  const [carToDelete, setCarToDelete] = useState(null);
  const [deletingAutoState, setDeletingAutoState] = useState(false);
  const [toast, setToast] = useState(null);

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [carouselModalOpen, setCarouselModalOpen] = useState(false);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [creationMode, setCreationMode] = useState('manual'); // 'manual' | 'ai'

  const welcomeName = useMemo(() => session?.username ?? 'Administrador', [session]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!loading && pagination.total > 0 && adminPage > pagination.totalPages) {
      setAdminPage(pagination.totalPages);
    }
  }, [adminPage, loading, pagination.total, pagination.totalPages]);

  const handleEdit = useCallback((auto) => {
    setEditingAuto(auto);
    // Auto-scroll preciso directamente al panel de arriba sin abrir el teclado
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleSubmit = async ({ id, values, existingPhotos, removedPhotos, newFiles }) => {
    try {
      if (id) {
        await updateAuto({ id, values, existingPhotos, removedPhotos, newFiles });
        setEditingAuto(null);
        showToast(`Vehículo "${values.marca} ${values.modelo}" actualizado correctamente.`);
        return;
      }
      await createAuto({ values, newFiles });
      setAdminPage(1);
      showToast(`Vehículo "${values.marca} ${values.modelo}" publicado con éxito.`);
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

  const handleDelete = (auto) => {
    setCarToDelete(auto);
  };

  const handleConfirmDelete = async () => {
    if (!carToDelete) return;
    const deletedName = `${carToDelete.marca} ${carToDelete.modelo}`;
    setDeletingAutoState(true);
    try {
      await deleteAuto(carToDelete);
      if (autos.length === 1 && adminPage > 1) setAdminPage((p) => Math.max(1, p - 1));
      if (editingAuto?.id === carToDelete.id) setEditingAuto(null);
      setCarToDelete(null);
      showToast(`Vehículo "${deletedName}" eliminado correctamente.`);
    } catch (err) {
      console.error('Error al eliminar vehículo:', err);
      showToast('Error al eliminar el vehículo.', 'error');
    } finally {
      setDeletingAutoState(false);
    }
  };

  return (
    <main className="section-shell space-y-4 sm:space-y-6 lg:space-y-8 py-4 sm:py-7 lg:py-10">
      <AdminHeader
        welcomeName={welcomeName}
        onOpenReport={() => navigate('/admin/report')}
        onOpenRateConfig={() => setConfigModalOpen(true)}
        onOpenAgentConfig={() => setAgentModalOpen(true)}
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

      <div ref={formRef} className="scroll-mt-28">
        {!editingAuto && (
          <div className="flex justify-center mb-3 sm:mb-5">
            <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1 dark:bg-dm-900 border border-slate-200 dark:border-dm-800 shadow-xs">
              <button
                type="button"
                onClick={() => setCreationMode('manual')}
                className={`flex items-center gap-1.5 sm:gap-2 rounded-full px-3.5 py-1.5 sm:px-5 sm:py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  creationMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-dm-800 dark:text-white ring-1 ring-slate-900/5 dark:ring-white/10'
                    : 'text-slate-500 hover:text-slate-700 dark:text-dm-400 dark:hover:text-dm-200'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Carga Manual
              </button>
              <button
                type="button"
                onClick={() => setCreationMode('ai')}
                className={`flex items-center gap-1.5 sm:gap-2 rounded-full px-3.5 py-1.5 sm:px-5 sm:py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  creationMode === 'ai'
                    ? 'bg-gradient-to-r from-accent-500 to-accent-600 text-white shadow-md shadow-accent-500/20 ring-1 ring-accent-500/50'
                    : 'text-slate-500 hover:text-accent-600 dark:text-dm-400 dark:hover:text-accent-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Carga con IA
              </button>
            </div>
          </div>
        )}

        {creationMode === 'ai' && !editingAuto ? (
          <AdminAICreator
            onCancel={() => setCreationMode('manual')}
            onSubmit={async (formData) => {
              await handleSubmit(formData);
              setCreationMode('manual');
            }}
            saving={saving}
          />
        ) : (
          <AutoForm
            currentAuto={editingAuto}
            onCancel={() => setEditingAuto(null)}
            onSubmit={handleSubmit}
            saving={saving}
          />
        )}
      </div>

      {loading ? (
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

      {/* ===== MODAL: Asesor Virtual (IA) ===== */}
      {agentModalOpen && (
        <AgentPromptModal
          onClose={() => setAgentModalOpen(false)}
          onSaved={(msg) => showToast(msg, 'success')}
        />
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

      {/* ===== TOAST: Notificaciones flotantes ===== */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </main>
  );
}
