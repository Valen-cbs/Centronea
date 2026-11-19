/** Sólo se permite volver a la portada y sus filtros, nunca a un origen externo. */
export function safeCatalogReturn(value: unknown) {
  return typeof value === 'string' && /^\/(?:[?#]|$)/.test(value) ? value : '/';
}

export function catalogReturnFromLocation(location: { pathname: string; search: string; hash: string }) {
  return location.pathname === '/' ? `/${location.search}${location.hash}` : '/';
}
