import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { useToast } from '../../contexts/ToastContext.jsx';
import { useAdminWork } from '../../hooks/useAdminWork.js';
import { adminWork } from '../../services/adminWork.js';
import { compareCatalogVersions } from '../../lib/catalogRevision.js';
import { readAdminExchangeRate } from '../../services/adminCommandAdapters.js';

const reported = new WeakSet<object>();

export default function AdminWorkFeedback() {
  const navigate = useNavigate();
  const work = useAdminWork();
  const { showToast } = useToast();
  const { configMap, configReady, updateUsdToArsRate, refreshConfig } = useConfig();
  const knownRevision = configMap?.usd_to_ars_revision;

  useEffect(() => {
    for (const entry of work) {
      if (entry.status === 'failed' && !reported.has(entry)) {
        reported.add(entry);
        if (entry.command.kind === 'rate') void refreshConfig().catch(() => {});
        const { command } = entry;
        const draft = command.kind === 'save' && !entry.uncertain;
        showToast(entry.error || 'No se pudo guardar el cambio.', 'error', 0, command.kind === 'rate' && !entry.uncertain ? undefined : {
          label: draft ? 'Ver borrador' : 'Reintentar',
          onClick: () => {
            if (draft) {
              if (command.draft.id != null) navigate(`/admin/editar/${command.draft.id}`);
              else navigate('/admin/vehiculos', { state: { newVehicle: true } });
            } else {
              void adminWork.retry(entry.id).catch(() => showToast('No se pudo recuperar el cambio.', 'error'));
            }
          },
        });
      }
    }
  }, [work, showToast, refreshConfig, navigate]);

  useEffect(() => {
    const latest = work.reduce<(typeof work)[number]['receipt']>((best, entry) => {
      const receipt = entry.receipt;
      if (entry.status !== 'confirmed' || entry.command.kind !== 'rate' || receipt?.value == null || !receipt.revision) return best;
      if (best?.revision && compareCatalogVersions(receipt.revision, best.revision) <= 0) return best;
      return receipt;
    }, undefined);
    if (!latest?.revision || latest.value == null) return;
    if (knownRevision === undefined) {
      if (!configReady) return;
      let active = true;
      void readAdminExchangeRate().then(current => {
        if (active && current.value != null) updateUsdToArsRate(current.value, current.version, current.revision);
      }).catch(() => {});
      return () => { active = false; };
    }
    if (knownRevision === 'missing' || compareCatalogVersions(latest.revision, knownRevision) > 0) {
      updateUsdToArsRate(latest.value, latest.version, latest.revision);
    }
  }, [work, knownRevision, configReady, updateUsdToArsRate]);

  return null;
}
