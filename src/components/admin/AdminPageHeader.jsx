import { ArrowLeft } from 'lucide-react';
import './admin.css';

export default function AdminPageHeader({ title, description, onBack, isDirty = false, children }) {
  return (
    <header className="admin-page-heading">
      <div className="admin-page-toolbar">
        <button type="button" onClick={onBack} className="admin-back bg-white dark:bg-dm-900 text-slate-600 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-800" aria-label="Volver al panel" title="Volver al panel">
          <ArrowLeft /><span>Volver</span>
        </button>
        {children && <div className="admin-heading-actions">{children}</div>}
      </div>
      <div className="admin-page-title">
        <p className="admin-eyebrow mb-2">Centronea · Administración</p>
        <h1 className="text-slate-950 dark:text-white">{title}</h1>
        {description && <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-dm-400">{description}</p>}
        {isDirty && <span className="admin-dirty"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Cambios sin guardar</span>}
      </div>
    </header>
  );
}
