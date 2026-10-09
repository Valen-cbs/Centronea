import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Save, Car } from 'lucide-react';
import AutoForm from '../components/admin/AutoForm.jsx';
import { useAutoDetail } from '../hooks/useAutoDetail.js';
import { useToast } from '../contexts/ToastContext.jsx';
import { saveCar } from '../services/carService.js';

export default function AdminCarEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { auto, loading, error } = useAutoDetail(id);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  const handleSubmit = async ({ id: carId, values, existingPhotos, removedPhotos, newFiles }) => {
    setSaving(true);
    try {
      await saveCar({ id: carId, values, existingPhotos, removedPhotos, newFiles });
      showToast('Cambios guardados correctamente', 'success');
      navigate('/admin');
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
      <main className="admin-desktop-wide mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 py-10 flex min-h-[50vh] items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-accent-500" />
      </main>
    );
  }

  if (error || !auto) {
    return (
      <main className="admin-desktop-wide mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-4">
        <div className="glass-panel p-6 text-center space-y-4">
          <p className="text-sm font-medium text-slate-700 dark:text-dm-200">
            {error || 'El vehículo no fue encontrado.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al panel</span>
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-desktop-wide mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 py-2.5 sm:py-8 space-y-3 sm:space-y-6 xl:space-y-5">
      {/* 
        ============================================================
        CABECERA MÓVIL (sm:hidden)
        Sticky en la parte superior: Botón Volver, Título y Guardar.
        Consistente con AdminAgent y AdminCarouselHeader.
        ============================================================
      */}
      <header className="sm:hidden sticky top-2 z-20 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/95 dark:bg-dm-900/90 border border-slate-200/80 dark:border-white/10 shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-xs hover:bg-slate-100 dark:hover:bg-dm-700 active:scale-95 transition cursor-pointer shrink-0"
          title="Volver al panel"
          aria-label="Volver al panel"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-dm-400" />
          <span>Volver</span>
        </button>

        <div className="flex items-center gap-1.5 min-w-0">
          <h1 className="text-xs font-bold text-slate-900 dark:text-white truncate">
            Editar vehículo
          </h1>
        </div>

        <button
          type="button"
          onClick={handleTriggerSubmit}
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg bg-accent-500 hover:bg-accent-600 px-3 py-1 text-xs font-semibold text-white dark:text-dm-950 shadow-xs active:scale-95 transition disabled:opacity-50 cursor-pointer shrink-0"
          aria-label="Guardar"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span>{saving ? 'Guardando' : 'Guardar'}</span>
        </button>
      </header>

      {/* 
        ============================================================
        CABECERA DESKTOP (PC)
        Limpia, espaciosa, con botón Volver a la izquierda y Guardar a la derecha.
        Consistente con toda la aplicación.
        ============================================================
      */}
      <section className="hidden sm:flex glass-panel flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="btn-secondary inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            title="Volver al panel"
            aria-label="Volver al panel"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-dm-400" />
            <span>Volver</span>
          </button>

          <div className="h-7 w-px bg-slate-200 dark:bg-dm-700 shrink-0" />

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white truncate">
                Editar vehículo
              </h1>
              <span className="p-2 rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400 shrink-0">
                <Car className="w-5 h-5" />
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-dm-400 truncate">
              {auto ? `${auto.marca || ''} ${auto.modelo || ''}${auto.anio ? ` · Año ${auto.anio}` : ''}` : 'Modificá la ficha técnica, fotos y precios del vehículo.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleTriggerSubmit}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 active:scale-95 transition disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Guardar</span>
              </>
            )}
          </button>
        </div>
      </section>

      <AutoForm
        currentAuto={auto}
        onCancel={() => navigate('/admin')}
        onSubmit={handleSubmit}
        saving={saving}
        hideHeaderTitle
        hideTopCancel
        formId="car-form"
      />
    </main>
  );
}
