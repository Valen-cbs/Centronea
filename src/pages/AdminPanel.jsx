import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AdminHeader from '../components/admin/AdminHeader.jsx';
import AdminHome from '../components/admin/AdminHome.jsx';
import AdminTable from '../components/admin/AdminTable.jsx';
import AdminTrashTable from '../components/admin/AdminTrashTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import DeleteCarModal from '../components/admin/DeleteCarModal.jsx';
import EmptyTrashModal from '../components/admin/EmptyTrashModal.jsx';
import RateConfigModal from '../components/admin/RateConfigModal.jsx';
import CarSaleModal from '../components/admin/CarSaleModal.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import { ArrowLeft } from 'lucide-react';
import LoadingGrid from '../components/LoadingGrid.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { useAdminAuth } from '../hooks/useAdminAuth.js';
import { useAdminAutos } from '../hooks/useAdminAutos.js';

const ADMIN_PAGE_SIZE = 12;

export default function AdminPanel() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, logout } = useAdminAuth();
  const [adminView, setAdminView] = useState(() => location.state?.newVehicle ? 'catalog' : ['catalog', 'sold', 'trash'].includes(location.state?.adminView) ? location.state.adminView : 'home');
  const [adminSearch, setAdminSearch] = useState('');
  const [adminEstado, setAdminEstado] = useState('Todos');
  const [adminSortBy, setAdminSortBy] = useState('published_desc');
  const [adminPage, setAdminPage] = useState(1);

  const { autos, loading, saving, error, pagination, createAuto, deleteAuto, restoreAuto, emptyTrash, markSold, unmarkSold, permanentlyDelete } = useAdminAutos({
    query: adminSearch,
    estado: adminEstado,
    sortBy: adminSortBy,
    page: adminPage,
    pageSize: ADMIN_PAGE_SIZE,
    trash: adminView === 'trash' ? 'only' : 'exclude',
    sold: adminView === 'sold' ? 'only' : 'exclude',
  }, { enabled: adminView !== 'home' });

  const formRef = useRef(null);
  const [carToDelete, setCarToDelete] = useState(null);
  const [carToSell, setCarToSell] = useState(null);
  const [formExpanded, setFormExpanded] = useState(Boolean(location.state?.newVehicle));
  const [draftDirty, setDraftDirty] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [pendingDestination, setPendingDestination] = useState(null);
  const [deletingAutoState, setDeletingAutoState] = useState(false);
  const [emptyTrashModalOpen, setEmptyTrashModalOpen] = useState(false);
  const [emptyingTrashState, setEmptyingTrashState] = useState(false);
  const { showToast } = useToast();

  const [configModalOpen, setConfigModalOpen] = useState(Boolean(location.state?.openRateConfig));

  const welcomeName = useMemo(() => session?.username ?? 'Administrador', [session]);

  useEffect(() => {
    if (location.state?.newVehicle || location.state?.adminView || location.state?.openRateConfig) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!loading && adminPage > pagination.totalPages) {
      setAdminPage(pagination.totalPages);
    }
  }, [adminPage, loading, pagination.total, pagination.totalPages]);

  const handleEdit = useCallback((auto) => {
    navigate(`/admin/editar/${auto.id}`, { state: { auto } });
  }, [navigate]);

  const handleSubmit = async ({ values, newFiles }) => {
    try {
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
    if (draftDirty && formExpanded) {
      setPendingDestination(`view:${nextView}`);
      return;
    }
    setFormExpanded(false);
    setAdminView(nextView);
    setAdminPage(1);
    setAdminSearch('');
    setAdminEstado('Todos');
  }, [draftDirty, formExpanded]);

  const handleNewVehicle = () => {
    handleViewChange('catalog');
    setFormExpanded(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleReturnHome = () => {
    handleViewChange('home');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleToolNavigation = path => {
    if (draftDirty) setPendingDestination(path);
    else navigate(path);
  };

  const handleDelete = (auto) => {
    setCarToDelete(auto);
  };

  const handleConfirmDelete = async () => {
    if (!carToDelete) return;
    setDeletingAutoState(true);
    const isPermanent = adminView === 'trash';
    try {
      await (isPermanent ? permanentlyDelete : deleteAuto)(carToDelete);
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
      const result = await restoreAuto(auto);
      showToast(result.sold_at ? 'Vehículo restaurado a Autos vendidos' : 'Vehículo restaurado correctamente', 'success');
    } catch (err) {
      console.error('Error al restaurar vehículo:', err);
      showToast('Error al restaurar el vehículo.', 'error');
    }
  };

  const handleConfirmSale = async () => {
    if (!carToSell || saving) return;
    const isSold = Boolean(carToSell.sold_at);
    try {
      await (isSold ? unmarkSold : markSold)(carToSell);
      setCarToSell(null);
      showToast(isSold ? 'Vehículo publicado nuevamente' : 'Vehículo guardado como vendido', 'success', 5000, {
        label: isSold ? 'Ver publicados' : 'Ver vendidos',
        onClick: () => handleViewChange(isSold ? 'catalog' : 'sold'),
      });
    } catch (err) {
      showToast(err.message || 'No se pudo guardar el cambio.', 'error');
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
    <main className={'admin-ui admin-dashboard' + (formExpanded ? ' admin-tool-workspace admin-desktop-wide' : '')}>
      <AdminHeader
        welcomeName={welcomeName}
        title={formExpanded ? 'Nuevo vehículo' : adminView === 'home' ? 'Inicio' : 'Administración'}
        mobileTitle={formExpanded ? 'Nuevo vehículo' : adminView === 'home' ? 'Inicio' : 'Panel'}
        onHome={() => handleViewChange('home')}
        activeTool={!formExpanded && adminView === 'home' ? 'home' : undefined}
        description={formExpanded ? 'Completá la ficha, las fotos y el precio.' : undefined}
        onOpenReport={() => handleToolNavigation('/admin/report')}
        onOpenRateConfig={() => setConfigModalOpen(true)}
        onOpenAgentConfig={() => handleToolNavigation('/admin/asesor')}
        onOpenCarouselConfig={() => handleToolNavigation('/admin/carrusel')}
        adminView={formExpanded ? null : adminView}
        onViewChange={handleViewChange}
        onNewVehicle={formExpanded ? undefined : handleNewVehicle}
        showInventoryViews
        showThemeToggle={adminView === 'home' && !formExpanded}
        headerActions={formExpanded || adminView !== 'home' ? <button type="button" onClick={handleReturnHome} disabled={saving} className="btn-secondary admin-tool-back gap-1.5" aria-label="Volver al inicio"><ArrowLeft className="h-4 w-4" /><span>Volver</span></button> : undefined}
        formExpanded={formExpanded}
        saving={saving}
        sectionTotal={adminView !== 'home' && !loading && !adminSearch.trim() && adminEstado === 'Todos' ? pagination.total : undefined}
        showSearch={false}
        onLogout={() => draftDirty ? setPendingDestination('/logout') : logout('/')}
      />

      <div className="admin-dashboard-content">

      {formExpanded && draftDirty && <p className="admin-workspace-dirty"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Cambios sin guardar</p>}

      {error && adminView !== 'home' && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
          {error}
        </div>
      )}

      {!formExpanded && adminView === 'home' && <AdminHome onViewChange={handleViewChange} onOpenRateConfig={() => setConfigModalOpen(true)} onNavigate={handleToolNavigation} />}

      {['catalog', 'home'].includes(adminView) && (
        <details hidden={adminView === 'home'} id="admin-new-car-form" ref={formRef} className="admin-create admin-dashboard-create" open={formExpanded} onToggle={event => setFormExpanded(event.currentTarget.open)}>
          <summary>Nuevo vehículo</summary>
          <AutoForm
            key={formKey}
            currentAuto={null}
            onSubmit={handleSubmit}
            saving={saving}
            hideHeaderTitle
            onDirtyChange={setDraftDirty}
          />
        </details>
      )}

      {!formExpanded && adminView !== 'home' && (adminView === 'trash' ? (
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
            loading={loading}
            showSearch
            searchValue={adminSearch}
            onSearch={handleSearch}
            estado={adminEstado}
            onEstadoChange={handleEstadoChange}
            sortBy={adminSortBy}
            onSortChange={handleSortChange}
            pagination={pagination}
            onPageChange={handlePageChange}
          />
        )
      ) : loading ? (
        <LoadingGrid items={3} />
      ) : (
        <AdminTable
          autos={autos}
          onEdit={handleEdit}
          onDelete={handleDelete}
          saving={saving}
          showSearch
          searchValue={adminSearch}
          onSearch={handleSearch}
          estado={adminEstado}
          onEstadoChange={handleEstadoChange}
          sortBy={adminSortBy}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={handlePageChange}
          isSold={adminView === 'sold'}
          onMarkSold={setCarToSell}
          onUnmarkSold={setCarToSell}
        />
      ))}

      </div>

      <UnsavedChangesModal isOpen={Boolean(pendingDestination)} isSaving={saving} onClose={() => setPendingDestination(null)} onDiscard={() => {
        const destination = pendingDestination;
        setPendingDestination(null);
        setDraftDirty(false);
        setFormKey(value => value + 1);
        if (destination === '/logout') logout('/');
        else if (destination.startsWith('view:') || destination === '/admin') {
          setFormExpanded(false);
          setAdminView(destination === '/admin' ? 'home' : destination.slice(5));
          setAdminPage(1);
          setAdminSearch('');
          setAdminEstado('Todos');
        } else navigate(destination);
      }} />

      {carToSell && (
        <CarSaleModal car={carToSell} isSaving={saving} onClose={() => !saving && setCarToSell(null)} onConfirm={handleConfirmSale} />
      )}

      {/* ===== MODAL: Cotización del Dólar ===== */}
      {configModalOpen && (
        <RateConfigModal onClose={() => setConfigModalOpen(false)} />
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
