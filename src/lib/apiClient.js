import { getAdminSession, logoutAdmin } from './adminAuth.js';

export class ApiError extends Error {
  constructor(message, status, issues = []) { super(message); this.name = 'ApiError'; this.status = status; this.issues = issues; }
}

const inFlightRequests = new Map();

async function request(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const token = getAdminSession()?.token;

  // Determinar si la petición requiere autenticación administrativa:
  // Métodos mutantes o endpoints explícitos de administración.
  const isExplicitAdminRequest =
    Boolean(options.auth) ||
    Boolean(options.admin) ||
    method !== 'GET' ||
    endpoint.includes('photos=all') ||
    endpoint.includes('scope=admin') ||
    endpoint.includes('/api/admin') ||
    endpoint.startsWith('/api/login') ||
    endpoint.startsWith('/api/upload');

  const attachToken = Boolean(token && isExplicitAdminRequest);

  // Deduplicación en vuelo: si dos componentes solicitan el mismo GET público al mismo tiempo,
  // reutilizan la misma promesa de red en lugar de abrir peticiones duplicadas a Vercel
  const isDeduplicable = method === 'GET' && !attachToken;
  if (isDeduplicable && inFlightRequests.has(endpoint)) {
    return inFlightRequests.get(endpoint).promise;
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(attachToken ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const entry = { promise: null };
  const executeRequest = async () => {
    try {
      const response = await fetch(endpoint, {
        ...options,
        // GETs públicos: respetar Cache-Control del servidor (s-maxage, stale-while-revalidate).
        // Requests autenticados y mutaciones: no cachear nunca.
        cache: options.cache ?? (isDeduplicable ? 'default' : 'no-store'),
        headers,
      });

      const data = await response.json().catch(() => { throw new ApiError('Respuesta inválida del servidor.', response.status >= 400 ? response.status : 502); });

      if (!response.ok) {
        if (response.status === 401 && token) {
          logoutAdmin();
        }
        throw new ApiError(data.error || `Error ${response.status}: ${response.statusText}`, response.status, data.issues);
      }

      return data;
    } finally {
      if (isDeduplicable) {
        if (inFlightRequests.get(endpoint) === entry) inFlightRequests.delete(endpoint);
      }
    }
  };

  if (isDeduplicable) inFlightRequests.set(endpoint, entry);
  const promise = executeRequest();
  entry.promise = promise;

  return promise;
}

export const api = {
  invalidateCatalogRequests() {
    for (const endpoint of inFlightRequests.keys()) {
      if (/^\/api\/autos(?:[/?]|$)/.test(endpoint)) inFlightRequests.delete(endpoint);
    }
  },
  get(path, queryParams = {}, options = {}) {
    const searchParams = new URLSearchParams();
    Object.entries(queryParams).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.set(key, String(value));
      }
    });

    const queryString = searchParams.toString();
    const url = queryString ? `${path}?${queryString}` : path;

    return request(url, { method: 'GET', ...options });
  },

  post(path, body, options = {}) {
    return request(path, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    });
  },

  put(path, body, options = {}) {
    return request(path, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    });
  },

  delete(path, body, options = {}) {
    return request(path, {
      method: 'DELETE',
      ...(body ? { body: JSON.stringify(body) } : {}),
      ...options,
    });
  },
};

/**
 * Cliente HTTP de chat y voz.
 * Desacopla los componentes de red directos y unifica la configuración de endpoints.
 */
export const chatApi = {
  /**
   * Envía mensajes a /api/chat y devuelve el stream HTTP Response
   * @param {{ messages: Array<{role: string, content: string}>, sessionId?: string, mode?: 'chat'|'live', currentCarId?: string, signal?: AbortSignal }} params
   * @returns {Promise<Response>}
   */
  async streamChat({ messages, sessionId = 'web-session', mode = 'chat', currentCarId, signal }) {
    const payload = {
      messages: messages.filter(m => m.content?.trim()).slice(mode === 'live' ? -6 : -10),
      sessionId,
      mode,
    };
    if (currentCarId) {
      payload.currentCarId = currentCarId;
    }

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Error ${response.status}: ${response.statusText}`);
    }

    return response;
  },

  /**
   * Sintetiza texto a voz neural argentina MP3 (/api/tts)
   * Usa GET para segmentos breves y POST para textos más largos.
   * @param {{ text: string, voice?: string, signal?: AbortSignal }} params
   * @returns {Promise<ArrayBuffer>}
   */
  async synthesizeSpeech({ text, voice = 'es-AR-TomasNeural', signal }) {
    const isShortText = typeof text === 'string' && text.length > 0 && text.length < 500;

    let res;
    if (isShortText) {
      const params = new URLSearchParams({ text, voice });
      res = await fetch(`/api/tts?${params.toString()}`, {
        method: 'GET',
        signal,
      });
    } else {
      res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice }),
        signal,
      });
    }

    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al sintetizar voz`);
    }

    return res.arrayBuffer();
  },
};
