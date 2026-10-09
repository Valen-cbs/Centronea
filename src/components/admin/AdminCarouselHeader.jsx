import { Save, Loader2 } from 'lucide-react';
import AdminPageHeader from './AdminPageHeader.jsx';

export default function AdminCarouselHeader({ handleBack, handleSave, isSaving, isDirty }) {
  return (
    <AdminPageHeader title="Configurar Carrusel" description="Seleccioná los vehículos de cada ciclo y revisá su rotación." onBack={handleBack} isDirty={isDirty}>
      <button type="button" onClick={handleSave} disabled={isSaving} className="btn-primary gap-2">
        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        <span>{isSaving ? 'Guardando...' : 'Guardar'}</span>
      </button>
    </AdminPageHeader>
  );
}
