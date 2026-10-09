const DB_NAME = 'centronea_drafts_db';
const STORE_NAME = 'car_photo_drafts';
const DB_VERSION = 1;

function openPhotoDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB unavailable'));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Guarda los archivos de imagen seleccionados en IndexedDB para protegerlos
 * de la pérdida de estado provocada por la suspensión de pestañas en Android/iOS.
 */
export async function saveDraftFiles(autoId, files) {
  if (!Array.isArray(files) || files.length === 0) {
    await clearDraftFiles(autoId);
    return true;
  }
  try {
    const db = await openPhotoDB();
    const key = autoId || 'new';
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const records = files.map((f) => {
        const rawBlob = f instanceof Blob ? f : (f?.file instanceof Blob ? f.file : null);
        return {
          file: rawBlob || f,
          name: f.name || 'foto.jpg',
          type: f.type || 'image/jpeg',
          size: f.size || 0,
          lastModified: f.lastModified || Date.now(),
        };
      }).filter((r) => Boolean(r.file));
      store.put(records, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

/**
 * Recupera los archivos de imagen previamente seleccionados desde IndexedDB.
 */
export async function loadDraftFiles(autoId) {
  try {
    const db = await openPhotoDB();
    const key = autoId || 'new';
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const records = req.result;
        if (Array.isArray(records)) {
          const files = records
            .map((r) => {
              if (r.file instanceof Blob) {
                if (r.file instanceof File) return r.file;
                return new File([r.file], r.name || 'foto.jpg', {
                  type: r.type || 'image/jpeg',
                  lastModified: r.lastModified || Date.now(),
                });
              }
              return null;
            })
            .filter(Boolean);
          resolve(files);
        } else {
          resolve([]);
        }
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

/**
 * Elimina las fotos de borrador del vehículo de IndexedDB.
 */
export async function clearDraftFiles(autoId) {
  try {
    const db = await openPhotoDB();
    const key = autoId || 'new';
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}
