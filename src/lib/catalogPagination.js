/** Metadatos compartidos por catálogo público y administración. */
export function catalogPagination(total, { page, pageSize }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return { page, pageSize, total, totalPages, hasMore: page < totalPages };
}
