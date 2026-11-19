import type { ComponentType } from 'react';

const loaders = {
  panel: () => import('../pages/AdminPanel.jsx'),
  edit: () => import('../pages/AdminCarEdit.jsx'),
  carousel: () => import('../pages/AdminCarousel.jsx'),
  activity: () => import('../pages/AdminActivity.jsx'),
  report: () => import('../pages/AdminReport.jsx'),
  agent: () => import('../pages/AdminAgent.jsx'),
};
type AdminPage = keyof typeof loaders;
type PageModule = { default: ComponentType };
const pending = new Map<AdminPage, Promise<PageModule>>();

export function loadAdminPage(page: AdminPage): Promise<PageModule> {
  const cached = pending.get(page);
  if (cached) return cached;
  const request = loaders[page]().catch(error => { pending.delete(page); throw error; });
  pending.set(page, request);
  return request;
}

/** Sólo descarga código ante intención de navegar; nunca consulta datos. */
export function prepareAdminPage(path: string) {
  const page = path.startsWith('/admin/editar/') ? 'edit'
    : path === '/admin/carrusel' ? 'carousel'
      : path === '/admin/actividad' ? 'activity'
        : path === '/admin/report' ? 'report'
          : path === '/admin/asesor' ? 'agent' : 'panel';
  void loadAdminPage(page).catch(() => {});
}
