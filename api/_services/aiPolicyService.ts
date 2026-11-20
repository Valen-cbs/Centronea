import { aiCapability, modelKey, workflowSchema } from '../../shared/aiPolicy.ts';
import type { AiPolicy } from '../../shared/aiPolicy.ts';
import { HttpError } from '../_lib/httpError.ts';
import { getPolicyRevision, publishPolicy, restorePolicy } from '../_repositories/aiOperationsRepository.ts';
import { modelsFor, refreshRuntimeAiPolicy } from './aiRuntimePolicy.ts';
import { probeModel, listProviderModels, getProviderKey } from './aiModelRegistry.ts';

export async function saveAiPolicy(revision: number, policy: AiPolicy) {
  const current = await getPolicyRevision();
  if (current.revision !== revision) throw new HttpError(409, 'La configuración cambió. Volvé a cargarla antes de guardar.');
  const next = new Map(workflowSchema.options.flatMap(workflow => modelsFor(workflow, policy).map(model =>
    [`${aiCapability[workflow]}:${modelKey(model)}`, { workflow, model }] as const)));
  const previous = new Set(workflowSchema.options.flatMap(workflow => modelsFor(workflow, current.policy).map(model =>
    `${aiCapability[workflow]}:${modelKey(model)}`)));
  const additions = [...next].filter(([identity]) => !previous.has(identity));
  // Omitir respaldos heredados que ya estaban configurados sin clave en este entorno.
  for (const workflow of workflowSchema.options) {
    if (!modelsFor(workflow, policy).some(model => getProviderKey(model.provider))) {
      throw new HttpError(400, `Configurá al menos un proveedor disponible para ${workflow}.`);
    }
  }
  if (additions.length > 12) throw new HttpError(400, 'Aplicá los cambios de modelos en dos tandas para poder validarlos.');
  const providers = [...new Set(additions.map(([, { model }]) => model.provider))];
  const listings = await Promise.all(providers.map(provider => listProviderModels(provider)));
  for (const [, { workflow, model }] of additions) {
    const listing = listings.find(item => item.provider === model.provider);
    if (!listing?.models.find(item => item.id === model.id && item.capabilities.includes(aiCapability[workflow]))) {
      throw new HttpError(400, `${model.id} no está disponible para la función elegida.`);
    }
  }
  await Promise.all(additions.map(([, { workflow, model }]) => probeModel(model, workflow)));
  const updated = await publishPolicy(revision, policy);
  if (!updated) throw new HttpError(409, 'La configuración cambió. Volvé a cargarla antes de guardar.');
  refreshRuntimeAiPolicy(updated.policy);
  return updated;
}

export async function restoreAiPolicy(revision: number) {
  const previous = await restorePolicy(revision);
  if (!previous) throw new HttpError(409, 'No se pudo restaurar esa versión. Volvé a cargar la configuración.');
  refreshRuntimeAiPolicy(previous.policy);
  return previous;
}
