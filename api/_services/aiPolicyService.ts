import { aiCapability, aiWorkflowNames, modelKey, workflowSchema } from '../../shared/aiPolicy.ts';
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
      throw new HttpError(400, `${aiWorkflowNames[workflow]} necesita al menos un modelo con un proveedor configurado.`);
    }
  }
  const providers = [...new Set(additions.map(([, { model }]) => model.provider))];
  const listings = await Promise.all(providers.map(async provider => {
    const listing = await listProviderModels(provider);
    // Discovery and save can land on different Vercel instances.
    const missing = additions.some(([, { model }]) => model.provider === provider &&
      !listing.models.some(option => option.id === model.id));
    return !listing.unavailable && missing ? listProviderModels(provider, true) : listing;
  }));
  for (const [, { workflow, model }] of additions) {
    const listing = listings.find(item => item.provider === model.provider);
    if (!getProviderKey(model.provider)) {
      throw new HttpError(422, `Falta la clave del proveedor de ${model.id} (${aiWorkflowNames[workflow]}).`);
    }
    if (listing?.unavailable) {
      throw new HttpError(503, `No pudimos consultar el proveedor de ${model.id}. Reintentá en unos instantes.`);
    }
    if (!listing?.models.find(item => item.id === model.id && item.capabilities.includes(aiCapability[workflow]))) {
      throw new HttpError(422, `${model.id} no está disponible para «${aiWorkflowNames[workflow]}». Elegí otro modelo.`);
    }
  }
  const budget = AbortSignal.timeout(30_000);
  const cancellation = new AbortController();
  const signal = AbortSignal.any([budget, cancellation.signal]);
  // Cada proveedor recibe una prueba por vez para evitar ráfagas de cuota.
  try {
    await Promise.all(providers.map(async provider => {
      for (const [, { workflow, model }] of additions) {
        if (model.provider === provider) await probeModel(model, workflow, signal);
      }
    }));
  } catch (error) {
    cancellation.abort();
    throw error;
  }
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
