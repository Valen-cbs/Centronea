const ADMIN_USER = 'miguel';
const ADMIN_PASSWORD = 'meolvide01';
const STORAGE_KEY = 'centronea_admin_session';

function getSessionStorage() {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function loginAdmin(username, password) {
  const normalizedUsername = username.trim().toLowerCase();

  if (normalizedUsername !== ADMIN_USER || password !== ADMIN_PASSWORD) {
    return { ok: false, message: 'Usuario o contraseña incorrectos.' };
  }

  const sessionPayload = {
    username: ADMIN_USER,
    loggedAt: new Date().toISOString(),
  };

  const storage = getSessionStorage();

  if (!storage) {
    return { ok: false, message: 'No se pudo acceder al almacenamiento del navegador.' };
  }

  storage.setItem(STORAGE_KEY, JSON.stringify(sessionPayload));

  return { ok: true };
}

export function logoutAdmin() {
  const storage = getSessionStorage();
  storage?.removeItem(STORAGE_KEY);
}

export function getAdminSession() {
  const storage = getSessionStorage();
  const rawSession = storage?.getItem(STORAGE_KEY);

  if (!rawSession) {
    return null;
  }

  try {
    return JSON.parse(rawSession);
  } catch {
    storage?.removeItem(STORAGE_KEY);
    return null;
  }
}

export function isAdminAuthenticated() {
  return Boolean(getAdminSession());
}
