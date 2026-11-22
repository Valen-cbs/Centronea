import type { VehicleId } from '../types/catalog.js';
import { CHAT_CONTEXT_MESSAGES, MAX_CHAT_MESSAGE_LENGTH } from '../../shared/chatLimits.js';
import { getAdminSession, logoutAdmin } from './adminAuth.js';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly issues: unknown[] = []) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions extends RequestInit {
  auth?: boolean;
  admin?: boolean;
}

const inFlightRequests = new Map<string, { promise: Promise<unknown> | null }>();

async function request(endpoint: string, options: RequestOptions = {}): Promise<unknown> {
  const method = (options.method || 'GET').toUpperCase();
  const adminSession = getAdminSession();
  const token = adminSession?.token;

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
  const pending = isDeduplicable ? inFlightRequests.get(endpoint)?.promise : null;
  if (pending) return pending;

  const headers = {
    'Content-Type': 'application/json',
    ...(attachToken ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const entry: { promise: Promise<unknown> | null } = { promise: null };
  const executeRequest = async () => {
    try {
      const response = await fetch(endpoint, {
        ...options,
        // GETs públicos: respetar Cache-Control del servidor (s-maxage, stale-while-revalidate).
        // Requests autenticados y mutaciones: no cachear nunca.
        cache: options.cache ?? (isDeduplicable ? 'default' : 'no-store'),
        headers,
      });

      if (response.status === 401 && attachToken) {
        const current = getAdminSession();
        if (current && current.token === token && current.loggedAt === adminSession?.loggedAt) {
          logoutAdmin();
        }
      }

      const data: unknown = await response.json().catch(() => {
        const message = response.status === 413 ? 'El archivo supera el tamaño que admite el servidor.' : 'Respuesta inválida del servidor.';
        throw new ApiError(message, response.status >= 400 ? response.status : 502);
      });

      if (!response.ok) {
        const error = typeof data === 'object' && data !== null ? data as Record<string, unknown> : {};
        const message = typeof error.error === 'string' && error.error;
        throw new ApiError(message || `Error ${response.status}: ${response.statusText}`, response.status,
          Array.isArray(error.issues) ? error.issues : []);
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
  // El consumidor elige el DTO o valida la respuesta antes de usarla.
  get<Result = unknown>(path: string, queryParams: object = {}, options: RequestOptions = {}): Promise<Result> {
    const searchParams = new URLSearchParams();
    Object.entries(queryParams).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.set(key, String(value));
      }
    });

    const queryString = searchParams.toString();
    const url = queryString ? `${path}?${queryString}` : path;

    return request(url, { method: 'GET', ...options }) as Promise<Result>;
  },

  post<Result = unknown>(path: string, body?: unknown, options: RequestOptions = {}): Promise<Result> {
    return request(path, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }) as Promise<Result>;
  },

  put<Result = unknown>(path: string, body?: unknown, options: RequestOptions = {}): Promise<Result> {
    return request(path, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }) as Promise<Result>;
  },

  delete<Result = unknown>(path: string, body?: unknown, options: RequestOptions = {}): Promise<Result> {
    return request(path, {
      method: 'DELETE',
      ...(body ? { body: JSON.stringify(body) } : {}),
      ...options,
    }) as Promise<Result>;
  },
};

interface ChatRequest {
  messages: { role: string; content: string }[];
  sessionId?: string;
  currentCarId?: VehicleId;
  signal?: AbortSignal;
  inputMode?: 'voice';
}

/** Cliente HTTP de chat y voz. */
export const chatApi = {
  /**
   * Envía mensajes a /api/chat y devuelve el stream HTTP Response
   */
  async streamChat({ messages, sessionId = 'web-session', currentCarId, signal, inputMode }: ChatRequest): Promise<Response> {
    const payload = {
      messages: messages
        .filter(({ role, content }) => (role === 'user' || role === 'assistant') && content?.trim())
        .slice(-CHAT_CONTEXT_MESSAGES)
        .map(({ role, content }) => ({
          role, content: content.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH).replace(/[\uD800-\uDBFF]$/u, ''),
        })),
      sessionId,
      ...(currentCarId ? { currentCarId } : {}),
      ...(inputMode && { inputMode }),
    };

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
   * Mantiene el texto de la conversación fuera de URLs y cachés compartidas.
   */
  async synthesizeSpeech({ text, voice = 'es-AR-TomasNeural', signal }: {
    text: string; voice?: string; signal?: AbortSignal;
  }): Promise<ArrayBuffer> {
    const res = await fetch('/api/tts', {
      method: 'POST',
      cache: 'no-store',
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
