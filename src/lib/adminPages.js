const loaders = {
  panel: () => import('../pages/AdminPanel.jsx'),
  edit: () => import('../pages/AdminCarEdit.jsx'),
  carousel: () => import('../pages/AdminCarousel.jsx'),
  activity: () => import('../pages/AdminActivity.jsx'),
  report: () => import('../pages/AdminReport.jsx'),
  agent: () => import('../pages/AdminAgent.jsx'),
};
const pending = new Map();

export function loadAdminPage(page) {
  if (!pending.has(page)) {
    const request = loaders[page]().catch(error => { pending.delete(page); throw error; });
    pending.set(page, request);
  }
  return pending.get(page);
}

/** Sólo descarga código ante intención de navegar; nunca consulta datos. */
export function prepareAdminPage(path) {
  const page = path.startsWith('/admin/editar/') ? 'edit'
    : path === '/admin/carrusel' ? 'carousel'
      : path === '/admin/actividad' ? 'activity'
        : path === '/admin/report' ? 'report'
          : path === '/admin/asesor' ? 'agent' : 'panel';
  void loadAdminPage(page).catch(() => {});
}
