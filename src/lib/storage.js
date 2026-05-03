export const DEFAULT_CAR_IMAGE_URL =
  'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80';

export async function uploadCarImages(files = []) {
  return files.map((file) => {
    if (typeof URL !== 'undefined' && URL.createObjectURL) {
      return URL.createObjectURL(file);
    }

    if (file.preview) {
      return file.preview;
    }

    return DEFAULT_CAR_IMAGE_URL;
  });
}

export async function removeCarImages(urls = []) {
  urls.forEach((url) => {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  });
}
