type LightboxModule = typeof import('../components/CarLightbox.jsx');

let loading: Promise<LightboxModule> | undefined;
let loaded: LightboxModule | undefined;

export function getLoadedCarLightbox() {
  return loaded?.default;
}

export function loadCarLightbox() {
  return loading ??= import('../components/CarLightbox.jsx').then(module => {
    loaded = module;
    return module;
  }).catch(error => {
    loading = undefined;
    throw error;
  });
}

export function warmCarLightbox(photos: string[]) {
  void loadCarLightbox().then(module => module.warmGalleryPreviews(photos)).catch(() => {});
}
