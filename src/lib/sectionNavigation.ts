// Una única alineación para el header, los filtros y los enlaces a secciones.
/**
 * @param {string} sectionId
 * @param {{ behavior?: ScrollBehavior, offset?: number }} [options]
 */
export function scrollToSection(sectionId: string, { behavior = 'smooth', offset = 96 }: { behavior?: ScrollBehavior; offset?: number } = {}) {
  const target = document.getElementById(sectionId);
  if (!target) return;
  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const top = target.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top: Math.max(0, top), left: 0, behavior: prefersReducedMotion ? 'auto' : behavior });
}
