import type { MouseEvent } from 'react';
import { useUnsavedNavigation } from '../hooks/useUnsavedNavigation.js';
import { useBusinessGuideEditor } from '../hooks/useBusinessGuideEditor.js';
import {
  Save,
  Loader2,
} from 'lucide-react';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';



export default function AdminAgent() {
  const { guideText, setGuideText, isDirty, loading, loadError, saving, reload, save } = useBusinessGuideEditor();
  const navigation = useUnsavedNavigation({ isDirty, isSaving: saving });
  const handleSave = (event: MouseEvent<HTMLButtonElement>) => {
    event?.preventDefault();
    return save();
  };
  const handleSaveAndExit = async () => {
    if (await save()) navigation.proceed();
  };

  return (
    <AdminWorkspace title="CentroAI" mobileTitle="CentroAI" description="Guía de atención y directivas comerciales." activeTool="agent" onNavigate={navigation.requestNavigation} onBack={() => navigation.requestNavigation('/admin')} onRequestAction={navigation.requestAction} onDiscardChanges={navigation.allowNextUnload} isDirty={isDirty} saving={saving} actions={
      <button type="button" onClick={handleSave} disabled={saving || loading || Boolean(loadError) || !guideText.trim()} className="btn-secondary admin-tool-action admin-tool-primary gap-2">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        <span>{saving ? 'Guardando...' : 'Guardar'}</span>
      </button>
    }>
      <section className="admin-tool-panel admin-agent-panel admin-editor flex flex-col min-w-0">
        {/* Editor de Texto Integrado a Pantalla Completa (Sin caja anidada) */}
        <div className="flex-1 min-h-0 w-full flex flex-col relative">
          {loading ? (
            <div className="flex-1 w-full min-h-0 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-accent-500" />
              <span className="text-xs text-slate-500 dark:text-dm-400 font-medium">Cargando guía...</span>
            </div>
          ) : loadError ? (
            <div role="alert" className="flex flex-col items-center gap-3 p-5 text-center text-sm text-slate-600 dark:text-dm-300">
              <p>No se pudo cargar la guía comercial. Reintentá antes de editar.</p>
              <button type="button" onClick={reload} className="btn-secondary min-h-10 touch-manipulation">Reintentar</button>
            </div>
          ) : (
            <textarea
              value={guideText}
              onChange={(e) => setGuideText(e.target.value)}
              disabled={saving}
              aria-label="Directivas comerciales del asesor inteligente"
              className="editor-textarea flex-1 w-full border-0 rounded-none bg-transparent font-mono text-xs sm:text-sm text-slate-800 dark:text-dm-100 outline-none focus:outline-none focus:ring-0 resize-none leading-relaxed overflow-y-auto"
            />
          )}
        </div>

        {/* Barra Inferior Informativa de Estado */}
        <div className="admin-editor-footer border-t border-slate-100 dark:border-dm-800 flex items-center justify-between text-xs text-slate-400 dark:text-dm-400 font-mono">
          <p>
            {guideText.length.toLocaleString('es-AR')} caracteres
          </p>
        </div>
      </section>

      {/* Modal de confirmación para cambios sin guardar */}
      <UnsavedChangesModal
        isOpen={navigation.isOpen}
        isSaving={saving}
        onClose={navigation.cancel}
        onDiscard={navigation.discard}
        onSaveAndExit={handleSaveAndExit}
      />
    </AdminWorkspace>
  );
}
