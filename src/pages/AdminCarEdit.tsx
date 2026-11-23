import type { VehicleFormSubmission } from '../services/adminVehicleWork.js';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import VehicleSaveStatus from '../components/admin/VehicleSaveStatus.jsx';
import { useAutoDetail } from '../hooks/useAutoDetail.js';
import { useUnsavedNavigation } from '../hooks/useUnsavedNavigation.js';
import { useToast } from '../contexts/ToastContext.jsx';
import { safeInventoryReturn } from '../lib/adminInventoryNavigation.js';
import { saveCar } from '../services/carService.js';
import { useAdminVehicleWork } from '../hooks/useAdminVehicleWork.js';
import { adminVehicleWork, vehicleWorkKey, VehicleSessionChanged } from '../services/adminVehicleWork.js';

export default function AdminCarEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = safeInventoryReturn(location.state?.returnTo);
  const returnOptions = { state: { inventoryScroll: location.state?.inventoryScroll } };
  const { showToast } = useToast();
  const [formDirty, setFormDirty] = useState(false);
  const dirtyForm = useRef(false);
  const handleDirtyChange = useCallback((dirty: boolean) => {
    dirtyForm.current = dirty;
    setFormDirty(dirty);
  }, []);
  const savingFromThisPage = useRef(false);
  const workKey = vehicleWorkKey(id);
  const work = useAdminVehicleWork(id);
  const saving = work?.status === 'pending';
  const shouldRevalidate = useCallback(() => !savingFromThisPage.current && !dirtyForm.current, []);
  const { auto, loading, error, refetch } = useAutoDetail(id, { admin: true, shouldRevalidate, revalidationPaused: saving || formDirty });
  const waitingForRevision = (loading || Boolean(error)) && auto?.revision == null;
  const retained = work?.status === 'failed' && work.work.kind === 'form' ? work : undefined;
  const activeLocation = useRef<string | null>(null);
  useLayoutEffect(() => {
    activeLocation.current = location.key;
    return () => { activeLocation.current = null; };
  }, [location.key]);
  const navigation = useUnsavedNavigation({ isDirty: formDirty && !saving, onDiscard: () => adminVehicleWork.discard(workKey) });
  const { requestNavigation } = navigation;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  const handleSubmit = async (input: VehicleFormSubmission) => {
    if (waitingForRevision) return;
    const { onProgress: _onProgress, ...draft } = input;
    showToast('Guardado en curso. Podés seguir usando el panel.', 'info');
    savingFromThisPage.current = true;
    try {
      await adminVehicleWork.run(workKey, { kind: 'form', draft },
        ({ assertSession, reportProgress }) => saveCar({ ...draft, assertSession, onProgress: reportProgress }));
      showToast('Cambios guardados correctamente', 'success');
      if (activeLocation.current === location.key) navigation.navigateAfterSave(returnTo, returnOptions);
    } catch (err) {
      if (!(err instanceof VehicleSessionChanged)) {
        showToast((err instanceof Error && err.message) || 'Error al guardar los cambios.', 'error', 0, {
          label: 'Ver borrador',
          onClick: () => {
            if (activeLocation.current !== location.key) navigate(location.pathname, { state: location.state });
          },
        });
      }
      throw err;
    } finally {
      savingFromThisPage.current = false;
    }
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
    <AdminWorkspace title="Editar vehículo" mobileTitle="Editar" description={auto.marca + ' ' + auto.modelo + (auto.anio ? ' · Año ' + auto.anio : '')} onNavigate={requestNavigation} onBack={() => requestNavigation(returnTo, returnOptions)} onRequestAction={navigation.requestAction} onDiscardChanges={navigation.allowNextUnload} isDirty={formDirty && !saving} actions={
      <button type="button" onClick={handleTriggerSubmit} disabled={saving || waitingForRevision} className="btn-primary admin-tool-action admin-tool-primary gap-2" aria-label="Guardar">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        <span>{saving ? 'Guardando...' : 'Guardar'}</span>
      </button>
    }>
      {!saving && (loading ? <p role="status" className="mb-3 text-sm text-slate-600 dark:text-dm-300">Actualizando datos del vehículo…</p>
        : error ? <div className="mb-3 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm">{error}</p>
          <button type="button" onClick={refetch} className="btn-secondary">Reintentar consulta</button></div> : null)}
      {saving ? <VehicleSaveStatus progress={work.progress} /> : <AutoForm key={id} currentAuto={auto} onCancel={() => requestNavigation(returnTo, returnOptions)}
        onSubmit={handleSubmit} saving={waitingForRevision} hideHeaderTitle hideTopCancel formId="car-form" onDirtyChange={handleDirtyChange}
        retainedDraft={retained?.work.kind === 'form' ? retained.work.draft : undefined} previousError={retained?.error} />}
      <UnsavedChangesModal isOpen={navigation.isOpen} onClose={navigation.cancel} onDiscard={navigation.discard} />
    </AdminWorkspace>
  );
}
