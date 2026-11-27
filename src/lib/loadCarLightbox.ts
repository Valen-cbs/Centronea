export const loadCarLightbox = () => import('../components/CarLightbox.jsx');

export function warmCarLightbox(photos: string[]) {
  void loadCarLightbox().then(module => module.warmGalleryPreviews(photos)).catch(() => {});
}
