const VIEWS: Record<string, string | undefined> = { catalog: 'publicados', sold: 'vendidos', trash: 'papelera' };
const SORTS = new Set(['published_desc', 'published_asc', 'created_desc', 'created_asc']);

export function inventoryUrl({ view = 'catalog', query = '', sort = 'published_desc', page = 1 }: { view?: string; query?: string; sort?: string; page?: number } = {}) {
  const params = new URLSearchParams();
  if (view !== 'catalog' && VIEWS[view]) params.set('vista', VIEWS[view]);
  if (query.trim()) params.set('q', query);
  if (SORTS.has(sort) && sort !== 'published_desc') params.set('orden', sort);
  if (page > 1) params.set('pagina', String(page));
  return '/admin/vehiculos' + (params.size ? `?${params}` : '');
}

export function readInventoryLocation(location: { pathname: string; search: string }) {
  const params = new URLSearchParams(location.search);
  const view = Object.keys(VIEWS).find(key => VIEWS[key] === params.get('vista')) || 'catalog';
  const sort = params.get('orden');
  return {
    view: location.pathname === '/admin/vehiculos' ? view : 'home',
    query: params.get('q') || '',
    sort: sort && SORTS.has(sort) ? sort : 'published_desc',
    page: Math.max(1, Number.parseInt(params.get('pagina') ?? '', 10) || 1),
  };
}

export function safeInventoryReturn(value: unknown) {
  return typeof value === 'string' && (value === '/admin/vehiculos' || value.startsWith('/admin/vehiculos?')) ? value : '/admin/vehiculos';
}

export const INVENTORY_SORT_OPTIONS = [
  { value: 'published_desc', label: 'Última actualización', description: 'Más recientes primero', shortLabel: 'Últimos actualizados' },
  { value: 'published_asc', label: 'Última actualización', description: 'Más antiguos primero', shortLabel: 'Actualizados hace más tiempo' },
  { value: 'created_desc', label: 'Fecha de carga', description: 'Más recientes primero', shortLabel: 'Últimos cargados' },
  { value: 'created_asc', label: 'Fecha de carga', description: 'Más antiguos primero', shortLabel: 'Primeros cargados' },
];
