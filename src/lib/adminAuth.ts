const STORAGE_KEY = 'centronea_admin_session';

export interface AdminSession {
  token: string;
  username?: string;
  loggedAt?: string;
}

type LoginResult =
  | { ok: true; blocked?: never; message?: never; retryAfter?: never }
  | { ok: false; blocked: true; retryAfter: number; message?: never }
  | { ok: false; message: string; blocked?: never; retryAfter?: never };

function hasSessionToken(value: unknown): value is AdminSession {
  return typeof value === 'object' && value !== null && 'token' in value &&
    typeof value.token === 'string' && value.token.length > 0;
}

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

export async function loginAdmin(username: string, password: string): Promise<LoginResult> {
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 429) {
        const retryAfter = Number(res.headers?.get('Retry-After'));
        return { ok: false, blocked: true, retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 900 };
      }
      return { ok: false, message: data.error || 'Usuario o contraseña incorrectos.' };
    }

    if (!hasSessionToken(data)) return { ok: false, message: 'Respuesta inválida del servidor.' };
    const sessionPayload: AdminSession = {
      username: data.username || username,
      token: data.token,
      loggedAt: new Date().toISOString(),
    };

    const storage = getSessionStorage();

    if (!storage) {
      return { ok: false, message: 'No se pudo acceder al almacenamiento del navegador.' };
    }

    storage.setItem(STORAGE_KEY, JSON.stringify(sessionPayload));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('centronea_admin_auth'));
    }

    return { ok: true };
  } catch {
    return { ok: false, message: 'Error de conexión con el servidor.' };
  }
}

export function logoutAdmin() {
  const storage = getSessionStorage();
  storage?.removeItem(STORAGE_KEY);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('centronea_admin_auth'));
  }
}

export function getAdminSession(): AdminSession | null {
  const storage = getSessionStorage();
  const rawSession = storage?.getItem(STORAGE_KEY);

  if (!rawSession) {
    return null;
  }

  try {
    const session: unknown = JSON.parse(rawSession);
    if (hasSessionToken(session)) return session;
  } catch {
    // Un valor inválido se descarta igual que una sesión sin token.
  }
  storage?.removeItem(STORAGE_KEY);
  return null;
}

export function isAdminAuthenticated() {
  return Boolean(getAdminSession());
}
