import type { AutoCatalogItem } from '../types/domain.js';
import type { VehicleFormSubmission } from '../services/adminVehicleWork.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AdminHeader from '../components/admin/AdminHeader.jsx';
import AdminHome from '../components/admin/AdminHome.jsx';
import AdminTable from '../components/admin/AdminTable.jsx';
import AdminVehicleGallery from '../components/admin/AdminVehicleGallery.jsx';
import AdminTrashTable from '../components/admin/AdminTrashTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import VehicleSaveStatus from '../components/admin/VehicleSaveStatus.jsx';
import DeleteCarModal from '../components/admin/DeleteCarModal.jsx';
import EmptyTrashModal from '../components/admin/EmptyTrashModal.jsx';
import RateConfigModal from '../components/admin/RateConfigModal.jsx';
import CarSaleModal from '../components/admin/CarSaleModal.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import { ArrowLeft, CarFront, CircleCheck, Trash2 } from 'lucide-react';
import LoadingGrid from '../components/LoadingGrid.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { useAdminAuth } from '../hooks/useAdminAuth.js';
import { useAdminAutos } from '../hooks/useAdminAutos.js';
import { useUnsavedNavigation } from '../hooks/useUnsavedNavigation.js';
import { useAdminVehicleWork } from '../hooks/useAdminVehicleWork.js';
import { adminVehicleWork, vehicleWorkKey, VehicleSessionChanged } from '../services/adminVehicleWork.js';

import { inventoryUrl, readInventoryLocation } from '../lib/adminInventoryNavigation.js';
import { inventoryOverview } from '../services/adminDataService.js';
import { prepareAdminPage } from '../lib/adminPages.js';
import { isSoldVehicle, type CarState } from '../../shared/vehiclePublication.js';

const ADMIN_PAGE_SIZE = 12;

export default function AdminPanel() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAdminAuth();
  const [adminView, setAdminView] = useState(() => location.state?.newVehicle ? 'catalog' : ['catalog', 'sold', 'trash'].includes(location.state?.adminView) ? location.state.adminView : readInventoryLocation(location).view);
  const [adminSearch, setAdminSearch] = useState(() => readInventoryLocation(location).query);
  const [adminSortBy, setAdminSortBy] = useState(() => readInventoryLocation(location).sort);
  const [adminPage, setAdminPage] = useState(() => readInventoryLocation(location).page);

  const { autos, loading, isNavigating, saving, pendingAction, error, queryError, refetch, pagination, createAuto, deleteAuto, restoreAuto, emptyTrash, markSold, unmarkSold, permanentlyDelete } = useAdminAutos({
    query: adminSearch,
    sortBy: adminSortBy,
    page: adminPage,
    pageSize: ADMIN_PAGE_SIZE,
    trash: adminView === 'trash' ? 'only' : 'exclude',
    sold: adminView === 'sold' ? 'only' : 'exclude',
  }, { enabled: adminView !== 'home' });

  useEffect(() => {
    // Dos pantallas frecuentes, sólo código estático y después del primer render.
    const prepare = () => { prepareAdminPage('/admin/carrusel'); prepareAdminPage('/admin/editar/'); };
    if (typeof window.requestIdleCallback === 'function') {
      const task = window.requestIdleCallback(prepare, { timeout: 1500 });
      return () => window.cancelIdleCallback(task);
    }
    const task = window.setTimeout(prepare, 0);
    return () => window.clearTimeout(task);
  }, []);

  const formRef = useRef<HTMLDetailsElement>(null);
  const [carToDelete, setCarToDelete] = useState<AutoCatalogItem | null>(null);
  const [carToSell, setCarToSell] = useState<AutoCatalogItem | null>(null);
  const [formExpanded, setFormExpanded] = useState(Boolean(location.state?.newVehicle));
  const [formVisited, setFormVisited] = useState(Boolean(location.state?.newVehicle));
  const [galleryAuto, setGalleryAuto] = useState<AutoCatalogItem | null>(null);
  const updateGalleryPhotos = (id: AutoCatalogItem['id'], photos: string[]) => {
    setGalleryAuto(current => current?.id === id ? { ...current, fotos: photos, fotos_total: photos.length } : current);
  };
  useEffect(() => { if (formExpanded) setFormVisited(true); }, [formExpanded]);
  const [draftDirty, setDraftDirty] = useState(false);
  const creationWork = useAdminVehicleWork();
  const creating = creationWork?.status === 'pending';
  const retainedCreation = creationWork?.status === 'failed' && creationWork.work.kind === 'form' ? creationWork : undefined;
  const [formKey, setFormKey] = useState(0);
  const { requestAction, isOpen: navigationOpen, cancel: cancelNavigation, discard: discardNavigation, allowNextUnload } = useUnsavedNavigation({
    isDirty: draftDirty && !creating,
    isSaving: saving,
    onDiscard: () => {
      adminVehicleWork.discard(vehicleWorkKey());
      setDraftDirty(false);
      setFormExpanded(false);
      setFormKey(value => value + 1);
    },
  });
  const [deletingAutoState, setDeletingAutoState] = useState(false);
  const [emptyTrashModalOpen, setEmptyTrashModalOpen] = useState(false);
  const [emptyingTrashState, setEmptyingTrashState] = useState(false);
  const { showToast } = useToast();

  const [configModalOpen, setConfigModalOpen] = useState(Boolean(location.state?.openRateConfig));

  useEffect(() => {
    if (location.state?.adminView || location.state?.newVehicle) {
      if (location.state.newVehicle) setFormExpanded(true);
      navigate(inventoryUrl({ view: location.state.adminView || 'catalog' }), { replace: true, state: null });
      return;
    }
    const current = readInventoryLocation(location);
    setAdminView(current.view);
    setAdminSearch(current.query);
    setAdminSortBy(current.sort);
    setAdminPage(current.page);
  }, [location, navigate]);

  const returnScroll = useRef(location.state?.inventoryScroll);
  useEffect(() => {
    if (loading || returnScroll.current == null) return;
    const scroll = returnScroll.current;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: scroll, behavior: 'instant' });
      returnScroll.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [loading]);

  useEffect(() => {
    if (location.hash === '#actividad') navigate('/admin/actividad', { replace: true });
  }, [location.hash, navigate]);

  useEffect(() => {
    if (!loading && adminPage > pagination.totalPages) {
      setAdminPage(pagination.totalPages);
    }
  }, [adminPage, loading, pagination.total, pagination.totalPages]);

  const handleEdit = useCallback((auto: AutoCatalogItem) => {
    navigate(`/admin/editar/${auto.id}`, { state: { returnTo: inventoryUrl({ view: adminView, query: adminSearch, sort: adminSortBy, page: adminPage }), inventoryScroll: window.scrollY } });
  }, [navigate, adminView, adminSearch, adminSortBy, adminPage]);

  const handleSubmit = async (input: VehicleFormSubmission) => {
    const { onProgress: _onProgress, ...draft } = input;
    showToast('Publicación en curso. Podés seguir usando el panel.', 'info');
    try {
      await adminVehicleWork.run(vehicleWorkKey(), { kind: 'form', draft },
        ({ assertSession, reportProgress }) => createAuto({ ...draft, assertSession, onProgress: reportProgress }));
      showToast('Auto cargado correctamente', 'success');
    } catch (err) {
      if (!(err instanceof VehicleSessionChanged)) {
        showToast((err instanceof Error && err.message) || 'Error al guardar el vehículo.', 'error', 0, {
          label: 'Ver borrador',
          onClick: () => navigate(inventoryUrl(), { state: { newVehicle: true } }),
        });
      }
      throw err;
    }
  };

  const handleSearch = useCallback((next: string) => {
    setAdminSearch(next);
    setAdminPage(1);
    navigate(inventoryUrl({ view: adminView, query: next, sort: adminSortBy }), { replace: true });
  }, [navigate, adminView, adminSortBy]);

  const handleSortChange = useCallback((next: string) => {
    setAdminSortBy(next);
    setAdminPage(1);
    navigate(inventoryUrl({ view: adminView, query: adminSearch, sort: next }), { replace: true });
  }, [navigate, adminView, adminSearch]);

  const handlePageChange = useCallback((nextPage: number) => {
    const target = Math.min(Math.max(nextPage, 1), pagination.totalPages);
    if (loading || target === adminPage) return;
    setAdminPage(target);
    navigate(inventoryUrl({ view: adminView, query: adminSearch, sort: adminSortBy, page: target }));
  }, [navigate, adminView, adminSearch, adminSortBy, adminPage, loading, pagination.totalPages]);

  const handleViewChange = useCallback((nextView: string) => {
    requestAction(() => {
      setFormExpanded(false);
      setAdminView(nextView);
      setAdminPage(1);
      setAdminSearch('');
      navigate(nextView === 'home' ? '/admin' : inventoryUrl({ view: nextView, sort: adminSortBy }));
    });
  }, [navigate, adminSortBy, requestAction]);

  const handleNewVehicle = () => requestAction(() => {
    setAdminView('catalog');
    setFormExpanded(true);
    navigate(inventoryUrl({ view: 'catalog' }));
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  const handleReturnHome = () => {
    handleViewChange('home');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleToolNavigation = (path: string) => {
    requestAction(() => navigate(path));
  };

  const handleDelete = (auto: AutoCatalogItem) => {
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
      showToast((err instanceof Error && err.message) || 'Error al eliminar el vehículo.', 'error');
    } finally {
      setDeletingAutoState(false);
    }
  };

  const handleRestore = async (auto: AutoCatalogItem) => {
    try {
      const result = await restoreAuto(auto);
      const restored = { ...auto, ...result };
      showToast(isSoldVehicle(restored) ? 'Vehículo restaurado a Autos vendidos' : 'Vehículo restaurado correctamente', 'success');
    } catch (err) {
      console.error('Error al restaurar vehículo:', err);
      showToast((err instanceof Error && err.message) || 'Error al restaurar el vehículo.', 'error');
    }
  };

  const handleConfirmSale = async (republishCondition?: CarState) => {
    if (!carToSell || saving) return;
    const isSold = isSoldVehicle(carToSell);
    try {
      if (isSold) await unmarkSold(republishCondition ? { ...carToSell, republishCondition } : carToSell);
      else await markSold(carToSell);
      setCarToSell(null);
      showToast(isSold ? 'Vehículo publicado nuevamente' : 'Vehículo guardado como vendido', 'success', 5000, {
        label: isSold ? 'Ver publicados' : 'Ver vendidos',
        onClick: () => handleViewChange(isSold ? 'catalog' : 'sold'),
      });
    } catch (err) {
      showToast((err instanceof Error && err.message) || 'No se pudo guardar el cambio.', 'error');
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
      showToast((err instanceof Error && err.message) || 'Error al vaciar la papelera.', 'error');
    } finally {
      setEmptyingTrashState(false);
    }
  };

  return (
    <main className={'admin-ui admin-dashboard' + (formExpanded ? ' admin-tool-workspace admin-desktop-wide admin-new-car-expanded' : '')}>
      <AdminHeader
        title={formExpanded ? 'Nuevo vehículo' : adminView === 'home' ? 'Centronea' : 'Autos'}
        mobileTitle={formExpanded ? 'Nuevo vehículo' : adminView === 'home' ? 'Centronea' : 'Autos'}
        onHome={handleReturnHome}
        onOpenActivity={() => handleToolNavigation('/admin/actividad')}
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
        showThemeToggle
        headerActions={formExpanded || adminView !== 'home' ? <button type="button" onClick={handleReturnHome} disabled={saving} className="btn-secondary admin-tool-back gap-1.5" aria-label="Volver al inicio"><ArrowLeft className="h-4 w-4" /><span>Volver</span></button> : undefined}
        formExpanded={formExpanded}
        saving={saving}
        onLogout={() => requestAction(() => { allowNextUnload(); logout('/'); })}
      />

      <div className="admin-dashboard-content">

      {formExpanded && draftDirty && !creating && <p className="admin-workspace-dirty"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Cambios sin guardar</p>}

      {error && adminView !== 'home' && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
          <p role="alert">{error}</p>
          {queryError && <button type="button" className="btn-secondary mt-2" onClick={() => void refetch()}>Reintentar consulta</button>}
        </div>
      )}

      {!formExpanded && adminView === 'home' && <AdminHome overview={inventoryOverview} onViewChange={handleViewChange} onOpenRateConfig={() => setConfigModalOpen(true)} onNavigate={handleToolNavigation} />}

      {['catalog', 'home'].includes(adminView) && (
        <details hidden={adminView === 'home'} id="admin-new-car-form" ref={formRef} className="admin-create admin-dashboard-create" open={formExpanded} onToggle={event => setFormExpanded(event.currentTarget.open)}>
          <summary>Nuevo vehículo</summary>
          {creating ? <VehicleSaveStatus creating progress={creationWork.progress} /> : (formExpanded || formVisited) && <AutoForm
            key={formKey}
            currentAuto={null}
            onSubmit={handleSubmit}
            saving={saving}
            hideHeaderTitle
            onDirtyChange={setDraftDirty}
            retainedDraft={retainedCreation?.work.kind === 'form' ? retainedCreation.work.draft : undefined}
            previousError={retainedCreation?.error}
            onResetDraft={() => adminVehicleWork.discard(vehicleWorkKey())}
          />}
        </details>
      )}

      {!formExpanded && adminView !== 'home' && <section className="admin-inventory-section" aria-label="Inventario de vehículos">
        {pendingAction === 'restore' && <p role="status" className="px-3 py-2 text-sm text-slate-700 dark:text-dm-200">Restaurando vehículo…</p>}
        {(loading || isNavigating) && <p role="status" className="px-3 py-2 text-sm text-slate-700 dark:text-dm-200">Actualizando inventario…</p>}
        <nav className="admin-inventory-tabs admin-section-tabs" aria-label="Estado de los vehículos">
          {[{ value: 'catalog', label: 'Publicados', icon: CarFront }, { value: 'sold', label: 'Vendidos', icon: CircleCheck }, { value: 'trash', label: 'Papelera', icon: Trash2 }].map(({ value, label, icon: Icon }) => <button key={value} type="button" aria-label={label} aria-pressed={adminView === value} disabled={saving} onClick={() => handleViewChange(value)}><Icon aria-hidden="true" /><span>{label}</span>{adminView === value && !loading && <span className="admin-inventory-tab-count" aria-label={`${pagination.total} ${pagination.total === 1 ? 'resultado' : 'resultados'}`}>{pagination.total}</span>}</button>)}
        </nav>
      {adminView === 'trash' ? (
        loading ? (
          <LoadingGrid items={3} />
        ) : (
          <AdminTrashTable
            onOpenPhotos={setGalleryAuto}
            showResultCount={false}
            sortBy={adminSortBy}
            onSortChange={handleSortChange}
            autos={autos}
            onRestore={handleRestore}
            onPermanentDelete={handleDelete}
            onEmptyTrash={() => setEmptyTrashModalOpen(true)}
            saving={saving}
            loading={isNavigating}
            showSearch
            searchValue={adminSearch}
            onSearch={handleSearch}
            pagination={pagination}
            onPageChange={handlePageChange}
          />
        )
      ) : loading ? (
        <LoadingGrid items={3} />
      ) : (
        <AdminTable
          onOpenPhotos={setGalleryAuto}
          key={adminView}
          showResultCount={false}
          autos={autos}
          onEdit={handleEdit}
          onDelete={handleDelete}
          saving={saving}
          loading={isNavigating}
          showSearch
          searchValue={adminSearch}
          onSearch={handleSearch}
          sortBy={adminSortBy}
          onSortChange={handleSortChange}
          pagination={pagination}
          onPageChange={handlePageChange}
          isSold={adminView === 'sold'}
          onMarkSold={setCarToSell}
          onUnmarkSold={setCarToSell}
        />
      )}
      </section>}

      </div>

      {galleryAuto && <AdminVehicleGallery key={galleryAuto.id} auto={galleryAuto}
        onClose={() => setGalleryAuto(null)} onPhotosSaved={updateGalleryPhotos} />}
      <UnsavedChangesModal isOpen={navigationOpen} isSaving={saving} onClose={cancelNavigation} onDiscard={discardNavigation} />

      {carToSell && (
        <CarSaleModal key={carToSell.id} car={carToSell} isSaving={saving} onClose={() => !saving && setCarToSell(null)} onConfirm={handleConfirmSale} />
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
