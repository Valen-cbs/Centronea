import { normalizeAutoRow } from '../lib/carNormalizer.js';
import type { AutoCatalogItem } from '../types/domain.js';
import { type VehicleFormSubmission, type VehicleMove, fromVehicleDraft, toVehicleDraft, vehicleKey } from '../services/adminCommands.js';
import { adminWork } from '../services/adminWork.js';
import { useAdminWork } from '../hooks/useAdminWork.js';
import { adminOperationId } from '../lib/adminOperationId.js';
import { fetchAdminAutosRows } from '../services/adminInventory.js';
import type { TrashTarget } from '../../shared/vehicleCommands.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AdminHeader from '../components/admin/AdminHeader.jsx';
import AdminHome from '../components/admin/AdminHome.jsx';
import AdminTable from '../components/admin/AdminTable.jsx';
import AdminVehicleGallery from '../components/admin/AdminVehicleGallery.jsx';
import AdminTrashTable from '../components/admin/AdminTrashTable.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import DeleteCarModal from '../components/admin/DeleteCarModal.jsx';
import EmptyTrashModal from '../components/admin/EmptyTrashModal.jsx';
import RateConfigModal from '../components/admin/RateConfigModal.jsx';
import CarSaleModal from '../components/admin/CarSaleModal.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import { ArrowLeft, CarFront, CircleCheck, Trash2 } from 'lucide-react';
import LoadingGrid from '../components/LoadingGrid.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { useAdminAuth } from '../hooks/useAdminAuth.js';
import { useAdminInventoryRows } from '../hooks/useAdminAutos.js';
import { useUnsavedNavigation } from '../hooks/useUnsavedNavigation.js';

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

  const { autos, loading, isNavigating, error: queryError, refetch, pagination, completeInventory, confirmedInventory } = useAdminInventoryRows({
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
  useEffect(() => { if (formExpanded) setFormVisited(true); }, [formExpanded]);
  const [draftDirty, setDraftDirty] = useState(false);
  const work = useAdminWork();
  const retainedCreation = work.findLast(entry => entry.status === 'failed' && !entry.uncertain &&
    entry.command.kind === 'save' && entry.command.draft.id == null);
  const retainedDraft = useMemo(() => retainedCreation?.command.kind === 'save'
    ? fromVehicleDraft(retainedCreation.command.draft) : undefined, [retainedCreation]);
  const [formKey, setFormKey] = useState(0);
  const { requestAction, isOpen: navigationOpen, cancel: cancelNavigation, discard: discardNavigation, allowNextUnload } = useUnsavedNavigation({
    isDirty: draftDirty,
    onDiscard: () => {
      if (retainedCreation) void adminWork.discard(retainedCreation.id);
      setDraftDirty(false);
      setFormExpanded(false);
      setFormKey(value => value + 1);
    },
  });
  const [emptyTrashModalOpen, setEmptyTrashModalOpen] = useState(false);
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
    const vehicleId = adminOperationId();
    await adminWork.enqueue({ kind: 'save', draft: toVehicleDraft(input), vehicleId, keys: [vehicleKey(vehicleId)] });
    if (retainedCreation) void adminWork.discard(retainedCreation.id);
    setFormExpanded(false);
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

  const move = async (auto: AutoCatalogItem, action: VehicleMove, condition?: CarState) => {
    try {
      const key = vehicleKey(auto.id);
      const previous = work.findLast(entry => entry.command.keys.includes(key) && entry.status === 'pending');
      const trash = action === 'restore' || action === 'permanent-delete'
        ? work.findLast(entry => entry.status !== 'failed' && entry.command.kind === 'move' &&
          entry.command.action === 'trash' && entry.command.keys.includes(key) &&
          auto.deleted_at === new Date(entry.createdAt).toISOString())
        : undefined;
      const after = new Set<string>();
      if (trash) after.add(trash.id);
      if (previous?.command.kind === 'move' || previous?.command.kind === 'save' && previous.command.draft.id == null) {
        after.add(previous.id);
      }
      await adminWork.enqueue({ kind: 'move', auto, action, condition, keys: [key], trashSource: trash?.id, after: [...after] });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No se pudo registrar el cambio.', 'error');
    }
  };

  const handleConfirmDelete = () => {
    if (!carToDelete) return;
    const auto = carToDelete;
    setCarToDelete(null);
    void move(auto, adminView === 'trash' ? 'permanent-delete' : 'trash');
  };

  const handleRestore = (auto: AutoCatalogItem) => { void move(auto, 'restore'); };

  const handleConfirmSale = (condition?: CarState) => {
    if (!carToSell) return;
    const auto = carToSell;
    setCarToSell(null);
    void move(auto, isSoldVehicle(auto) ? 'unsell' : 'sell', condition);
  };

  const handleConfirmEmptyTrash = async () => {
    setEmptyTrashModalOpen(false);
    try {
      let rows = completeInventory?.data;
      if (!rows) {
        const first = await fetchAdminAutosRows({ trash: 'only', pageSize: 100 });
        rows = [...first.data];
        for (let page = 2; rows.length < first.total; page += 1) {
          const next = await fetchAdminAutosRows({ trash: 'only', pageSize: 100, page });
          if (!next.data.length) break;
          rows.push(...next.data);
        }
      }
      const targets = rows.flatMap(row => {
        if (!row.deleted_at) return [];
        const id = String(row.id);
        const source = work.findLast(entry => entry.status === 'pending' && entry.command.kind === 'move' &&
          entry.command.action === 'trash' && String(entry.command.auto.id) === id)?.id;
        return [{ id, deleted_at: row.deleted_at, source } satisfies TrashTarget & { source?: string }];
      });
      await adminWork.enqueue({ kind: 'empty-trash', targets, keys: ['trash', ...targets.map(target => vehicleKey(target.id))],
        after: targets.flatMap(target => target.source ? [target.source] : []) });
      setAdminPage(1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No se pudo registrar el vaciado de papelera.', 'error');
    }
  };

  const currentGallery = galleryAuto && (normalizeAutoRow(
    confirmedInventory?.data.find(row => row.id === galleryAuto.id)) ?? galleryAuto);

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
        headerActions={formExpanded || adminView !== 'home' ? <button type="button" onClick={handleReturnHome} className="btn-secondary admin-tool-back gap-1.5" aria-label="Volver al inicio"><ArrowLeft className="h-4 w-4" /><span>Volver</span></button> : undefined}
        formExpanded={formExpanded}

        onLogout={() => requestAction(() => { allowNextUnload(); logout('/'); })}
      />

      <div className="admin-dashboard-content">

      {formExpanded && draftDirty && <p className="admin-workspace-dirty"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Cambios sin guardar</p>}

      {queryError && adminView !== 'home' && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
          <p role="alert">{queryError}</p>
          {queryError && <button type="button" className="btn-secondary mt-2" onClick={() => void refetch()}>Reintentar consulta</button>}
        </div>
      )}

      {!formExpanded && adminView === 'home' && <AdminHome overview={inventoryOverview} onViewChange={handleViewChange} onOpenRateConfig={() => setConfigModalOpen(true)} onNavigate={handleToolNavigation} />}

      {['catalog', 'home'].includes(adminView) && (
        <details hidden={adminView === 'home'} id="admin-new-car-form" ref={formRef} className="admin-create admin-dashboard-create" open={formExpanded} onToggle={event => setFormExpanded(event.currentTarget.open)}>
          <summary>Nuevo vehículo</summary>
          {(formExpanded || formVisited) && <AutoForm
            key={formKey}
            currentAuto={null}
            onSubmit={handleSubmit}

            hideHeaderTitle
            onDirtyChange={setDraftDirty}
            retainedDraft={retainedDraft}
            previousError={retainedCreation?.error}
            onResetDraft={() => { if (retainedCreation) void adminWork.discard(retainedCreation.id); }}
          />}
        </details>
      )}

      {!formExpanded && adminView !== 'home' && <section className="admin-inventory-section" aria-label="Inventario de vehículos">
        {(loading || isNavigating) && <p role="status" className="px-3 py-2 text-sm text-slate-700 dark:text-dm-200">Actualizando inventario…</p>}
        <nav className="admin-inventory-tabs admin-section-tabs" aria-label="Estado de los vehículos">
          {[{ value: 'catalog', label: 'Publicados', icon: CarFront }, { value: 'sold', label: 'Vendidos', icon: CircleCheck }, { value: 'trash', label: 'Papelera', icon: Trash2 }].map(({ value, label, icon: Icon }) => <button key={value} type="button" aria-label={label} aria-pressed={adminView === value} onClick={() => handleViewChange(value)}><Icon aria-hidden="true" /><span>{label}</span>{adminView === value && !loading && <span className="admin-inventory-tab-count" aria-label={`${pagination.total} ${pagination.total === 1 ? 'resultado' : 'resultados'}`}>{pagination.total}</span>}</button>)}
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

      {currentGallery && <AdminVehicleGallery key={currentGallery.id} auto={currentGallery}
        onClose={() => setGalleryAuto(null)} />}
      <UnsavedChangesModal isOpen={navigationOpen} onClose={cancelNavigation} onDiscard={discardNavigation} />

      {carToSell && (
        <CarSaleModal key={carToSell.id} car={carToSell} onClose={() => setCarToSell(null)} onConfirm={handleConfirmSale} />
      )}

      {/* ===== MODAL: Cotización del Dólar ===== */}
      {configModalOpen && (
        <RateConfigModal onClose={() => setConfigModalOpen(false)} />
      )}

      {/* ===== MODAL: Confirmación de Eliminación ===== */}
      {carToDelete && (
        <DeleteCarModal
          car={carToDelete}
          isPermanent={adminView === 'trash'}
          onClose={() => setCarToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* ===== MODAL: Confirmación de Vaciar Papelera ===== */}
      {emptyTrashModalOpen && (
        <EmptyTrashModal
          count={completeInventory?.data.filter(row => row.deleted_at).length ?? (adminSearch ? 0 : pagination.total)}
          onClose={() => setEmptyTrashModalOpen(false)}
          onConfirm={handleConfirmEmptyTrash}
        />
      )}
    </main>
  );
}
