/** Metadatos compartidos por catálogo público y administración. */
export function catalogPagination(total: number, { page, pageSize }: { page: number; pageSize: number }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return { page, pageSize, total, totalPages, hasMore: page < totalPages };
}
