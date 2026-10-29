import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/apiClient.js';
import { DEFAULT_GUIDE } from '../lib/defaultBusinessGuide.js';
import { useToast } from '../contexts/ToastContext.jsx';

/** Sólo una lectura válida habilita la edición y la escritura de directivas. */
export function useBusinessGuideEditor() {
  const [guideText, setGuideText] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const generation = useRef({ value: 0 });
  const saveInFlight = useRef(false);
  const { success, error } = useToast();

  const reload = useCallback(async () => {
    const request = ++generation.current.value;
    setLoading(true);
    setLoadError(false);
    try {
      const config = await api.get('/api/config', { scope: 'admin' });
      if (request !== generation.current.value) return;
      const text = config?.agent_business_guide || DEFAULT_GUIDE;
      setGuideText(text);
      setSavedSnapshot(text);
    } catch {
      if (request === generation.current.value) setLoadError(true);
    } finally {
      if (request === generation.current.value) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const requests = generation.current;
    reload();
    return () => { requests.value++; };
  }, [reload]);

  const save = async () => {
    if (loading || loadError || savedSnapshot === null || !guideText.trim() || saveInFlight.current) return false;
    saveInFlight.current = true;
    setSaving(true);
    const text = guideText.trim();
    try {
      await api.put('/api/config', { clave: 'agent_business_guide', valor: text });
      setGuideText(text);
      setSavedSnapshot(text);
      success('Directivas guardadas correctamente');
      return true;
    } catch {
      error('Ocurrió un error al guardar las directivas del asesor.');
      return false;
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  return {
    guideText, setGuideText, loading, loadError, saving, reload, save,
    isDirty: savedSnapshot !== null && guideText !== savedSnapshot,
  };
}
