import { compareCatalogVersions } from '../lib/catalogRevision.js';
import { fromVehicleDraft, toVehicleDraft, vehicleKey, type VehicleFormSubmission } from '../services/adminCommands.js';
import { adminWork } from '../services/adminWork.js';
import { useAdminWork } from '../hooks/useAdminWork.js';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import { useAutoDetail } from '../hooks/useAutoDetail.js';
import { useUnsavedNavigation } from '../hooks/useUnsavedNavigation.js';
import { safeInventoryReturn } from '../lib/adminInventoryNavigation.js';

export default function AdminCarEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = safeInventoryReturn(location.state?.returnTo);
  const returnOptions = { state: { inventoryScroll: location.state?.inventoryScroll } };
  const [formDirty, setFormDirty] = useState(false);
  const dirtyForm = useRef(false);
  const handleDirtyChange = useCallback((dirty: boolean) => {
    dirtyForm.current = dirty;
    setFormDirty(dirty);
  }, []);
  const work = useAdminWork();
  const key = vehicleKey(id ?? '');
  const retained = work.findLast(entry => entry.status === 'failed' && !entry.uncertain &&
    entry.command.kind === 'save' && entry.command.keys.includes(key));
  const retainedDraft = useMemo(() => retained?.command.kind === 'save'
    ? fromVehicleDraft(retained.command.draft) : undefined, [retained]);
  const shouldRevalidate = useCallback(() => !dirtyForm.current, []);
  const { auto, loading, error, refetch } = useAutoDetail(id, { admin: true, shouldRevalidate, revalidationPaused: formDirty });
  const waitingForRevision = (loading || Boolean(error)) && auto?.revision == null;
  const navigation = useUnsavedNavigation({ isDirty: formDirty, onDiscard: () => { if (retained) void adminWork.discard(retained.id); } });
  const { requestNavigation } = navigation;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  const handleSubmit = async (input: VehicleFormSubmission) => {
    if (!id || waitingForRevision) return;
    const revision = typeof input.expectedRevision === 'string' && input.expectedRevision.startsWith('edit:')
      ? input.expectedRevision.slice(5) : null;
    const crops = work.flatMap(entry => {
      if ((entry.command.kind !== 'crop' && entry.command.kind !== 'restore-photo') ||
          !entry.command.keys.includes(key) || entry.status === 'failed') return [];
      const relevant = entry.status === 'pending' || (revision != null && entry.receipt?.editRevision &&
        compareCatalogVersions(entry.receipt.editRevision, revision) > 0);
      return relevant ? [{ id: entry.id, index: entry.command.photo.index, restored: entry.command.kind === 'restore-photo' }] : [];
    });
    await adminWork.enqueue({
      kind: 'save', draft: toVehicleDraft(input), vehicleId: id, base: auto ?? undefined,
      keys: [key], after: crops.map(crop => crop.id), crops,
    });
    if (retained) void adminWork.discard(retained.id);
    navigation.navigateAfterSave(returnTo, returnOptions);
  };

  const handleTriggerSubmit = () => {
    const form = document.getElementById('car-form');
    if (form instanceof HTMLFormElement) {
      if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    }
  };

  if (loading && !auto) {
    return (
      <main className="admin-ui admin-shell admin-desktop-wide mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 py-10 flex min-h-[50vh] items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-accent-500" />
      </main>
    );
  }

  if (!auto) {
    return (
      <main className="admin-ui admin-shell admin-desktop-wide space-y-4">
        <div className="py-6 text-center space-y-4">
          <p className="text-sm font-medium text-slate-700 dark:text-dm-200">{error || 'El vehículo no fue encontrado.'}</p>
          <button type="button" onClick={() => navigate(returnTo, returnOptions)} className="btn-secondary gap-2"><ArrowLeft className="h-4 w-4" />Volver a autos</button>
        </div>
      </main>
    );
  }

  return (
    <AdminWorkspace title="Editar vehículo" mobileTitle="Editar" description={auto.marca + ' ' + auto.modelo + (auto.anio ? ' · Año ' + auto.anio : '')} onNavigate={requestNavigation} onBack={() => requestNavigation(returnTo, returnOptions)} onRequestAction={navigation.requestAction} onDiscardChanges={navigation.allowNextUnload} isDirty={formDirty} actions={
      <button type="button" onClick={handleTriggerSubmit} disabled={waitingForRevision} className="btn-primary admin-tool-action admin-tool-primary gap-2" aria-label="Guardar">
        <Save className="h-4 w-4" />
        <span>Guardar</span>
      </button>
    }>
      {loading ? <p role="status" className="mb-3 text-sm text-slate-600 dark:text-dm-300">Actualizando datos del vehículo…</p>
        : error ? <div className="mb-3 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm">{error}</p>
          <button type="button" onClick={refetch} className="btn-secondary">Reintentar consulta</button></div> : null}
      <AutoForm key={id} currentAuto={auto} onCancel={() => requestNavigation(returnTo, returnOptions)}
        onSubmit={handleSubmit} saving={waitingForRevision} hideHeaderTitle hideTopCancel formId="car-form" onDirtyChange={handleDirtyChange}
        retainedDraft={retainedDraft} previousError={retained?.error} />
      <UnsavedChangesModal isOpen={navigation.isOpen} onClose={navigation.cancel} onDiscard={navigation.discard} />
    </AdminWorkspace>
  );
}
