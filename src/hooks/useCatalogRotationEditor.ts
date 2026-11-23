import { useState } from 'react';
import { useConfig } from '../contexts/ConfigContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { MIX_CONFIG_KEY, readCatalogMix } from '../../shared/catalogMix.js';

type Settings = ReturnType<typeof readCatalogMix>;

export function useCatalogRotationEditor() {
  const { configMap, configReady, updateCatalogMix } = useConfig();
  const { success, error } = useToast();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const saved = readCatalogMix(configMap?.[MIX_CONFIG_KEY]);
  const settings = draft ?? saved;
  const isDirty = settings.hours !== saved.hours || settings.economySlots !== saved.economySlots;

  async function save() {
    if (saving || !configReady) return false;
    setSaving(true);
    try {
      await updateCatalogMix(settings);
      setDraft(null);
      success('Rotación del catálogo guardada');
      return true;
    } catch {
      error('No se pudo guardar la rotación. Volvé a intentarlo.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { settings, setDraft, isDirty, saving, ready: configReady, save };
}
