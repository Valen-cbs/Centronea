function getAdminToken() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem('centronea_admin_session');
    if (!raw) return null;
    const session = JSON.parse(raw);
    return session?.token ?? null;
  } catch {
    return null;
  }
}

async function request(endpoint, options = {}) {
  const token = getAdminToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(endpoint, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error ${response.status}: ${response.statusText}`);
  }

  return data;
}

export const api = {
  get(path, queryParams = {}) {
    const searchParams = new URLSearchParams();
    Object.entries(queryParams).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.set(key, String(value));
      }
    });

    const queryString = searchParams.toString();
    const url = queryString ? `${path}?${queryString}` : path;

    return request(url, { method: 'GET' });
  },

  post(path, body) {
    return request(path, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  put(path, body) {
    return request(path, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  delete(path) {
    return request(path, {
      method: 'DELETE',
    });
  },
};

/**
 * chatApi - Inversión de Dependencias (DIP) para los servicios de IA de CentroAI.
 * Desacopla los componentes de red directos y unifica la configuración de endpoints.
 */
export const chatApi = {
  /**
   * Envía mensajes a /api/chat y devuelve el stream HTTP Response
   * @param {{ messages: Array<{role: string, content: string}>, sessionId?: string, signal?: AbortSignal }} params
   * @returns {Promise<Response>}
   */
  async streamChat({ messages, sessionId = 'web-session', signal }) {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, sessionId }),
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
   * @param {{ text: string, voice?: string, signal?: AbortSignal }} params
   * @returns {Promise<ArrayBuffer>}
   */
  async synthesizeSpeech({ text, voice = 'es-AR-TomasNeural', signal }) {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice }),
      signal,
    });

    if (!res.ok) {
      throw new Error(`Error HTTP ${res.status} al sintetizar voz`);
    }

    return res.arrayBuffer();
  },
};
