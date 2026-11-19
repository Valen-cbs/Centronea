const WHATSAPP_HOSTS = new Set(['wa.me', 'api.whatsapp.com', 'web.whatsapp.com']);

/** Devuelve una referencia ya decodificada; null indica que no es un enlace de WhatsApp. */
export function getWhatsAppReference(value: string | URL) {
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    const isAppLink = url.protocol === 'whatsapp:' && (
      url.pathname === 'miguel' || url.pathname === 'send' || url.hostname === 'send'
    );
    const isWebLink = ['http:', 'https:'].includes(url.protocol) && WHATSAPP_HOSTS.has(url.hostname);
    if (!isAppLink && !isWebLink) return null;
    return url.searchParams.get('ref') || url.searchParams.get('context') ||
      url.searchParams.get('tema') || url.searchParams.get('text') || '';
  } catch {
    return null;
  }
}
