import type { VehicleId } from '../types/catalog.js';

// Sólo señales de invalidación: nunca guardar vehículos ni credenciales aquí.
const EVENT = 'centronea:admin-inventory-changed';
const STORAGE_KEY = 'centronea_admin_inventory_change';
const ACTIONS = ['create', 'update', 'photo', 'delete', 'restore', 'sell', 'unsell', 'permanent-delete', 'empty-trash'] as const;
type InventoryAction = typeof ACTIONS[number];
type InventoryMutation = { action: InventoryAction; id: string | null; nonce?: string };
type InventoryChange = InventoryMutation | { action: 'revalidate'; id?: undefined };

export function readAdminInventoryChange(event: StorageEvent): InventoryMutation | null {
  if (event.key !== STORAGE_KEY || !event.newValue) return null;
  try {
    const change = JSON.parse(event.newValue);
    if (ACTIONS.includes(change.action) && (change.id === null || typeof change.id === 'string')) return change;
  } catch {}
  return null;
}

export function notifyAdminInventoryChange(action: InventoryAction, id?: VehicleId | null) {
  if (typeof window === 'undefined') return;
  const change = { action, id: id == null ? null : String(id), nonce: `${Date.now()}-${Math.random()}` };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: change }));
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(change)); } catch {}
}

export function subscribeToAdminInventory(onChange: (change: InventoryChange) => void, { refreshOnFocus = true } = {}) {
  const local = (event: Event) => onChange((event as CustomEvent<InventoryChange>).detail);
  const storage = (event: StorageEvent) => {
    const change = readAdminInventoryChange(event);
    if (change) onChange(change);
  };
  // Revalidar al regresar al admin también recoge cambios hechos desde otro dispositivo.
  const focus = () => onChange({ action: 'revalidate' });
  window.addEventListener(EVENT, local);
  window.addEventListener('storage', storage);
  if (refreshOnFocus) window.addEventListener('focus', focus);
  return () => {
    window.removeEventListener(EVENT, local);
    window.removeEventListener('storage', storage);
    if (refreshOnFocus) window.removeEventListener('focus', focus);
  };
}
