import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';

const DEFAULT_REPORT_URL = 'https://datastudio.google.com/embed/reporting/c6ccd471-cd01-4732-91d7-9d3dad3a9624/page/YagxF';

export default function AdminReport() {
  const navigate = useNavigate();
  const reportUrl = import.meta.env?.VITE_ADMIN_REPORT_URL || DEFAULT_REPORT_URL;
  const externalReportUrl = reportUrl.includes('/embed/reporting/')
    ? reportUrl.replace('/embed/reporting/', '/reporting/')
    : reportUrl.replace('/embed/', '/');

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (isLoading) {
      const timer = setTimeout(() => setIsLoading(false), 6000);
      return () => clearTimeout(timer);
    }
  }, [isLoading]);

  return (
    <AdminWorkspace title="Informe Administrativo" mobileTitle="Informes" description="Estadísticas del catálogo de vehículos." activeTool="report" onBack={() => navigate('/admin')} actions={
      <a href={externalReportUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary admin-tool-action gap-2 admin-report-link" aria-label="Ver completo" title="Abrir en pantalla completa"><ExternalLink className="h-3.5 w-3.5" /><span>Ver completo</span></a>
    }>
      <section className="glass-panel overflow-hidden">
        <div className="admin-report-frame relative w-full bg-slate-100 dark:bg-dm-900">
          {isLoading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/80 dark:bg-dm-900/80 backdrop-blur-sm transition-opacity duration-300">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
              <p className="text-xs font-medium text-slate-600 dark:text-dm-300">
                Cargando informe...
              </p>
            </div>
          )}

          <iframe
            title="Informe administrativo de Centronea"
            src={reportUrl}
            frameBorder="0"
            className="h-full w-full border-0"
            allowFullScreen
            loading="lazy"
            sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            onLoad={() => setIsLoading(false)}
          />
        </div>
      </section>
    </AdminWorkspace>
  );
}
