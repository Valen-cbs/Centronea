export const CHAT_STORAGE_KEY = 'centronea_chat_session_v1';

function normalizeMessages(messages) {
  return messages
    .filter(message => message && message.role && typeof message.content === 'string' && message.content)
    .map((message, index) => ({
      id: message.id || `session-msg-${index}`,
      role: message.role,
      content: message.content,
    }));
}

/** La persistencia es opcional: incluso obtener sessionStorage puede lanzar SecurityError. */
export function getChatSessionMessages() {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.sessionStorage?.getItem(CHAT_STORAGE_KEY);
    const messages = raw ? JSON.parse(raw) : null;
    return Array.isArray(messages) && messages.length ? normalizeMessages(messages) : null;
  } catch {
    return null;
  }
}

export function saveChatSessionMessages(messages) {
  try {
    if (typeof window === 'undefined' || !Array.isArray(messages)) return;
    window.sessionStorage?.setItem(CHAT_STORAGE_KEY, JSON.stringify(normalizeMessages(messages)));
  } catch {
    // El chat continúa en memoria cuando el navegador bloquea o agota el almacenamiento.
  }
}

export function clearChatSessionMessages() {
  try {
    if (typeof window !== 'undefined') window.sessionStorage?.removeItem(CHAT_STORAGE_KEY);
  } catch {
    // La conversación en memoria no depende del almacenamiento del navegador.
  }
}
