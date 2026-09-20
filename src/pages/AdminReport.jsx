import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../hooks/useAdminAuth.js';

const DEFAULT_REPORT_URL = 'https://datastudio.google.com/embed/reporting/c6ccd471-cd01-4732-91d7-9d3dad3a9624/page/YagxF';

export default function AdminReport() {
  const navigate = useNavigate();
  const { logout } = useAdminAuth();
  const reportUrl = import.meta.env?.VITE_ADMIN_REPORT_URL || DEFAULT_REPORT_URL;

  return (
    <main className="section-shell space-y-8 py-10">
      <section className="glass-panel flex flex-col gap-5 px-6 py-7 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="inline-flex rounded-full bg-slate-100 dark:bg-dm-800 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-800 dark:text-dm-300">
            Gestión privada
          </span>
          <h1 className="mt-4 font-['Fraunces'] text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white">
            Informe Administrativo
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600 dark:text-dm-400">
            Panel de análisis y estadísticas del catálogo de vehículos.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="btn-secondary"
          >
            Volver al panel
          </button>
          <button
            type="button"
            onClick={() => {
              logout('/');
            }}
            className="btn-secondary"
          >
            Cerrar sesión
          </button>
        </div>
      </section>

      <section className="glass-panel overflow-hidden">
        <div className="border-b border-slate-100 dark:border-dm-800 px-6 py-5">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-accent-600 dark:text-accent-400">
            Reporte
          </span>
          <h2 className="mt-2 font-['Fraunces'] text-2xl font-semibold text-slate-950 dark:text-white">
            Informe en tiempo real
          </h2>
        </div>
        <div className="aspect-[4/3] min-h-[420px] w-full bg-slate-100 dark:bg-dm-900 sm:aspect-[16/10] lg:aspect-[16/9]">
          <iframe
            title="Informe administrativo de Centronea"
            src={reportUrl}
            frameBorder="0"
            className="h-full w-full border-0"
            allowFullScreen
            loading="lazy"
            sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          />
        </div>
      </section>
    </main>
  );
}
