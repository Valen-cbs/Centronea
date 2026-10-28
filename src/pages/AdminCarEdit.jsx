import { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import AutoForm from '../components/admin/AutoForm.jsx';
import { useAutoDetail } from '../hooks/useAutoDetail.js';
import { useBeforeUnloadWarning } from '../hooks/useBeforeUnloadWarning.js';
import { useToast } from '../contexts/ToastContext.jsx';
import { safeInventoryReturn } from '../lib/adminInventoryNavigation.js';
import { saveCar } from '../services/carService.js';

export default function AdminCarEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = safeInventoryReturn(location.state?.returnTo);
  const returnOptions = { state: { inventoryScroll: location.state?.inventoryScroll } };
  const { showToast } = useToast();
  const { auto, loading, error } = useAutoDetail(id);
  const [saving, setSaving] = useState(false);
  const [formDirty, setFormDirty] = useState(false);
  const allowNextUnload = useBeforeUnloadWarning(formDirty || saving);
  const [pendingNavigation, setPendingNavigation] = useState(null);

  const requestNavigation = (path, options) => {
    if (formDirty) setPendingNavigation({ path, options });
    else if (options) navigate(path, options);
    else navigate(path);
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  const handleSubmit = async ({ id: carId, values, existingPhotos, removedPhotos, newFiles }) => {
    setSaving(true);
    try {
      await saveCar({ id: carId, values, existingPhotos, removedPhotos, newFiles });
      showToast('Cambios guardados correctamente', 'success');
      navigate(returnTo, returnOptions);
    } catch (err) {
      showToast(err.message || 'Error al guardar los cambios.', 'error');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleTriggerSubmit = () => {
    const form = document.getElementById('car-form');
    if (form) {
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

  if (error || !auto) {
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
    <AdminWorkspace title="Editar vehículo" mobileTitle="Editar" description={auto.marca + ' ' + auto.modelo + (auto.anio ? ' · Año ' + auto.anio : '')} onNavigate={requestNavigation} onBack={() => requestNavigation(returnTo, returnOptions)} onDiscardChanges={allowNextUnload} isDirty={formDirty} saving={saving} actions={
      <button type="button" onClick={handleTriggerSubmit} disabled={saving} className="btn-primary admin-tool-action admin-tool-primary gap-2" aria-label="Guardar">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        <span>{saving ? 'Guardando...' : 'Guardar'}</span>
      </button>
    }>
      <AutoForm currentAuto={auto} onCancel={() => requestNavigation(returnTo, returnOptions)} onSubmit={handleSubmit} saving={saving} hideHeaderTitle hideTopCancel formId="car-form" onDirtyChange={setFormDirty} />
      <UnsavedChangesModal isOpen={Boolean(pendingNavigation)} isSaving={saving} onClose={() => setPendingNavigation(null)} onDiscard={() => { const destination = pendingNavigation; setPendingNavigation(null); if (destination.options) navigate(destination.path, destination.options); else navigate(destination.path); }} />
    </AdminWorkspace>
  );
}
