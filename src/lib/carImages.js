export async function updateImagesOrder() {
  // El orden real se persiste en autos.fotos cuando se guarda el vehiculo.
  return { ok: true };
}

function getPhotoUrl(photo) {
  if (!photo) {
    return '';
  }

  if (typeof photo === 'string') {
    return photo.trim();
  }

  if (typeof photo === 'object' && typeof photo.url === 'string') {
    return photo.url.trim();
  }

  return '';
}

export function normalizeCarPhotos(photos) {
  if (!photos) {
    return [];
  }

  if (Array.isArray(photos)) {
    return photos.map(getPhotoUrl).filter(Boolean);
  }

  if (typeof photos === 'string') {
    const trimmedPhotos = photos.trim();

    if (!trimmedPhotos) {
      return [];
    }

    try {
      const parsedPhotos = JSON.parse(trimmedPhotos);
      return normalizeCarPhotos(parsedPhotos);
    } catch {
      return [trimmedPhotos];
    }
  }

  const photoUrl = getPhotoUrl(photos);

  return photoUrl ? [photoUrl] : [];
}
