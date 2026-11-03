// Sólo señales de invalidación: nunca guardar vehículos ni credenciales aquí.
const EVENT = 'centronea:admin-inventory-changed';
const STORAGE_KEY = 'centronea_admin_inventory_change';
const ACTIONS = new Set(['create', 'update', 'delete', 'restore', 'sell', 'unsell', 'permanent-delete', 'empty-trash']);

export function notifyAdminInventoryChange(action, id) {
  if (typeof window === 'undefined') return;
  const change = { action, id: id == null ? null : String(id), nonce: `${Date.now()}-${Math.random()}` };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: change }));
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(change)); } catch {}
}

export function subscribeToAdminInventory(onChange) {
  const local = event => onChange(event.detail);
  const storage = event => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const change = JSON.parse(event.newValue);
      if (ACTIONS.has(change.action) && (change.id === null || typeof change.id === 'string')) onChange(change);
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
