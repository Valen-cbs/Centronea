// Sólo señales de invalidación: nunca guardar vehículos ni credenciales aquí.
const EVENT = 'centronea:admin-inventory-changed';
const STORAGE_KEY = 'centronea_admin_inventory_change';
import type { VehicleId } from '../types/catalog.js';

const ACTIONS = ['create', 'update', 'delete', 'restore', 'sell', 'unsell', 'permanent-delete', 'empty-trash'] as const;
type InventoryAction = typeof ACTIONS[number];
type InventoryChange = { action: InventoryAction; id: string | null; nonce: string } | { action: 'revalidate'; id?: undefined };

export function notifyAdminInventoryChange(action: InventoryAction, id?: VehicleId | null) {
  if (typeof window === 'undefined') return;
  const change = { action, id: id == null ? null : String(id), nonce: `${Date.now()}-${Math.random()}` };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: change }));
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(change)); } catch {}
}

export function subscribeToAdminInventory(onChange: (change: InventoryChange) => void) {
  const local = (event: Event) => onChange((event as CustomEvent<InventoryChange>).detail);
  const storage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const change = JSON.parse(event.newValue);
      if (ACTIONS.includes(change.action) && (change.id === null || typeof change.id === 'string')) onChange(change);
    } catch {}
  };
  // Revalidar al regresar al admin también recoge cambios hechos desde otro dispositivo.
  const focus = () => onChange({ action: 'revalidate' });
  window.addEventListener(EVENT, local);
  window.addEventListener('storage', storage);
  window.addEventListener('focus', focus);
  return () => {
    window.removeEventListener(EVENT, local);
    window.removeEventListener('storage', storage);
    window.removeEventListener('focus', focus);
  };
}
