import type { PublicVehicleRow } from '../types/catalog.js';
import { MessageCircle } from 'lucide-react';
import { useMemo } from 'react';
import { MIGUEL_WHATSAPP_PHONE, buildWhatsAppUrl } from '../../shared/constants.js';
import { useConfig } from '../contexts/ConfigContext.jsx';

type VehicleLabel = Pick<PublicVehicleRow, 'marca' | 'modelo' | 'anio'>;

export function buildWhatsappHref(auto: VehicleLabel | null | undefined, currentUrl?: string | null, phone = MIGUEL_WHATSAPP_PHONE) {
  if (!auto) return '#';
  const url = currentUrl || (typeof window !== 'undefined' ? window.location.href : '');
  const message = `Hola Centronea, me interesa consultar por el estado y disponibilidad de este auto: ${auto.marca} ${auto.modelo} ${auto.anio}. URL: ${url}`;
  return buildWhatsAppUrl({ phone, text: message });
}

export default function WhatsAppButton({
  auto,
  url = null,
  phone: propPhone = null,
  className = '',
  label = 'Consultar por WhatsApp',
}: { auto?: VehicleLabel | null; url?: string | null; phone?: string | null; className?: string; label?: string }) {
  const { whatsappPhone } = useConfig();
  const phone = propPhone || whatsappPhone || MIGUEL_WHATSAPP_PHONE;
  const href = useMemo(() => buildWhatsappHref(auto, url, phone), [auto, url, phone]);

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:-translate-y-0.5 focus:outline-none focus:ring-4 focus:ring-emerald-200 dark:focus:ring-emerald-900 ${className}`.trim()}
    >
      <MessageCircle className="h-4 w-4" />
      {label}
    </a>
  );
}
