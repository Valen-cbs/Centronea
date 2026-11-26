import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { useToast } from '../../contexts/ToastContext.jsx';
import { useAdminWork } from '../../hooks/useAdminWork.js';
import { adminWork } from '../../services/adminWork.js';
import { compareCatalogVersions } from '../../lib/catalogRevision.js';

const reported = new WeakSet<object>();
const appliedRates = new Set<string>();

export default function AdminWorkFeedback() {
  const navigate = useNavigate();
  const work = useAdminWork();
  const { showToast } = useToast();
  const { configMap, updateUsdToArsRate, refreshConfig } = useConfig();

  useEffect(() => {
    for (const entry of work) {
      if (entry.status === 'failed' && !reported.has(entry)) {
        reported.add(entry);
        if (entry.command.kind === 'rate') void refreshConfig();
        const { command } = entry;
        const draft = command.kind === 'save' && !entry.uncertain;
        showToast(entry.error || 'No se pudo guardar el cambio.', 'error', 0, {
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
      if (entry.status !== 'confirmed' || entry.command.kind !== 'rate' || appliedRates.has(entry.id)) continue;
      const { value, version, revision } = entry.receipt || {};
      if (revision && configMap?.usd_to_ars_revision &&
          compareCatalogVersions(revision, configMap.usd_to_ars_revision) < 0) continue;
      appliedRates.add(entry.id);
      updateUsdToArsRate(value ?? entry.command.value, version, revision);
    }
  }, [work, showToast, updateUsdToArsRate, refreshConfig, configMap?.usd_to_ars_revision, navigate]);

  return null;
}
