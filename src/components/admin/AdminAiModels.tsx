import { useEffect, useImperativeHandle, useState } from 'react';
import type { Ref } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/apiClient.js';
import { aiCapability, aiProfileNames, aiWorkflowNames, modelKey, profileIdSchema, workflowSchema } from '../../../shared/aiPolicy.js';
import type { AiPolicy, AiProfile, AiUsageDay, AiWorkflow, CatalogReport, ModelListing, PolicyRevision } from '../../../shared/aiPolicy.js';
import './admin-ai-models.css';

const viewParams = { scope: 'admin' } as const;
const policyView = '/api/config';
function failure(error: unknown) { return error instanceof Error ? error.message : 'No se pudo completar la operación.'; }

export interface AdminAiModelEditor { save(): Promise<boolean> }

export default function AdminAiModels({ ref, onDirtyChange, onBusyChange, onNavigate }: {
  ref?: Ref<AdminAiModelEditor>; onDirtyChange?: (dirty: boolean) => void; onBusyChange?: (saving: boolean) => void;
  onNavigate?: (path: string) => void;
}) {
  const [active, setActive] = useState<PolicyRevision | null>(null);
  const [draft, setDraft] = useState<AiPolicy | null>(null);
  const [listings, setListings] = useState<ModelListing[]>([]);
  const [usage, setUsage] = useState<AiUsageDay[] | null>(null);
  const [report, setReport] = useState<CatalogReport | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isDirty = Boolean(active && draft && JSON.stringify(active.policy) !== JSON.stringify(draft));
  useEffect(() => onDirtyChange?.(isDirty), [onDirtyChange, isDirty]);
  useEffect(() => onBusyChange?.(busy === 'configuración'), [onBusyChange, busy]);

  useEffect(() => {
    let current = true;
    api.get<PolicyRevision>(policyView, { ...viewParams, view: 'ai-policy' }).then(value => {
      if (current) { setActive(value); setDraft(value.policy); }
    }).catch(error => { if (current) setError(failure(error)); });
    api.get<CatalogReport | null>(policyView, { ...viewParams, view: 'ai-report' })
      .then(value => { if (current) setReport(value); }).catch(() => {});
    return () => { current = false; };
  }, []);

  async function run(action: string, work: () => Promise<void>) {
    if (busy) return false;
    setBusy(action); setError(''); setNotice('');
    try { await work(); return true; } catch (error) { setError(failure(error)); return false; }
    finally { setBusy(''); }
  }

  const updateModels = () => run('modelos', async () => {
    const response = await api.get<ModelListing[]>(policyView, { ...viewParams, view: 'ai-models', refresh: 1 });
    setListings(previous => response.map(value => value.unavailable
      ? { ...(previous.find(old => old.provider === value.provider) || value), unavailable: true } : value));
  });
  const publish = (restore = false) => run('configuración', async () => {
    if (!active || !draft) throw new Error('Cargá la política antes de continuar.');
    const response = await api.post<PolicyRevision>(policyView, restore ? { action: 'restore-ai-policy', revision: active.revision }
      : { action: 'save-ai-policy', revision: active.revision, policy: draft });
    setActive(response); setDraft(response.policy);
    setNotice(restore ? 'Configuración anterior restaurada.' : 'Configuración de modelos activada.');
  });
  useImperativeHandle(ref, () => ({ save: () => isDirty ? publish() : Promise.resolve(true) }));
  const loadPolicy = () => run('configuración', async () => {
    const value = await api.get<PolicyRevision>(policyView, { ...viewParams, view: 'ai-policy' });
    setActive(value); setDraft(value.policy);
  });
  const loadUsage = () => run('consumo', async () => {
    setUsage(await api.get<AiUsageDay[]>(policyView, { ...viewParams, view: 'ai-usage' }));
  });
  const analyze = () => run('informe', async () => {
    const result = await api.post<CatalogReport | null>(policyView, { action: 'run-catalog-review' });
    setReport(result);
    if (!result) setNotice('Ya hay una revisión del catálogo en curso.');
  });
  const setRoute = (workflow: AiWorkflow, index: number, profile: AiProfile | '') => setDraft(value => {
    if (!value) return value;
    const chain = [...value.routes[workflow]];
    if (!profile) chain.splice(index, 1);
    else if (chain.includes(profile)) {
      const previous = chain.indexOf(profile);
      if (index < chain.length) [chain[index], chain[previous]] = [chain[previous], chain[index]];
    } else chain[index] = profile;
    return { ...value, routes: { ...value.routes, [workflow]: chain } };
  });
  const available = listings.flatMap(result => result.models);
  const changedWorkflows = active && draft ? workflowSchema.options.filter(workflow => {
    const chain = (policy: AiPolicy) => policy.routes[workflow].map(profile => modelKey(policy.profiles[profile])).join(',');
    return chain(active.policy) !== chain(draft);
  }) : [];
  const versionDate = (date: string) => new Date(date).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });

  return <div className="admin-ai-models" aria-busy={Boolean(busy)}>
    <section aria-label="Perfiles de IA">
      <h2>Perfiles</h2>
      <p>Cambiá el modelo de cada perfil y elegí en qué funciones usarlo.</p>
      <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={updateModels}>Actualizar modelos</button>
      {listings.map(({ provider, checkedAt, unavailable }) => <small key={provider}>
        {provider === 'google' ? 'Google' : 'Groq'} · {unavailable ? 'Sin respuesta o sin clave' : 'Disponible'}{checkedAt ? ` · ${versionDate(checkedAt)}` : ''}
      </small>)}
      {draft && <fieldset disabled={Boolean(busy)} className="admin-ai-model-grid">
        <legend>Modelos por perfil</legend>
        {profileIdSchema.options.map(profile => {
          const model = draft.profiles[profile];
          const options = available.some(item => modelKey(item) === modelKey(model)) ? available : [{ ...model, label: model.id }, ...available];
          return <label key={profile}>{aiProfileNames[profile]}
            <select value={modelKey(model)} onChange={event => {
              const selected = available.find(option => modelKey(option) === event.target.value);
              if (selected) setDraft({ ...draft, profiles: { ...draft.profiles, [profile]: { provider: selected.provider, id: selected.id } } });
            }}>{options.map(option => <option key={modelKey(option)} value={modelKey(option)}>{option.provider} · {option.label}{option.id.endsWith('-latest') ? ' (alias)' : ''}</option>)}</select>
          </label>;
        })}
      </fieldset>}
    </section>

    {draft && <section aria-label="Asignación de modelos">
      <h2>Asignaciones</h2>
      <p>Se intenta primero el perfil principal. Los respaldos se prueban en el orden indicado.</p>
      {workflowSchema.options.map(workflow => {
        const chain = draft.routes[workflow];
        const canUse = (profile: AiProfile) => {
          const option = available.find(item => modelKey(item) === modelKey(draft.profiles[profile]));
          return !option || option.capabilities.includes(aiCapability[workflow]);
        };
        const slots = Math.min(workflow === 'catalog' ? 2 : 4, chain.length + 1);
        return <fieldset key={workflow} disabled={Boolean(busy)} className="admin-ai-model-grid">
          <legend>{aiWorkflowNames[workflow]}</legend>
          {Array.from({ length: slots }, (_, index) => {
            const label = index === 0 ? 'Principal' : `Respaldo ${index}`;
            return <label key={label}>{label}
              <select aria-label={`${aiWorkflowNames[workflow]} · ${label}`} value={chain[index] || ''}
                onChange={event => setRoute(workflow, index, event.target.value as AiProfile | '')}>
                {index > 0 && <option value="">Sin respaldo</option>}
                {profileIdSchema.options.map(profile => <option key={profile} value={profile}
                  disabled={chain[index] !== profile && (!canUse(profile) || (index >= chain.length && chain.includes(profile)))}>
                  {aiProfileNames[profile]} · {draft.profiles[profile].id}
                </option>)}
              </select>
            </label>;
          })}
        </fieldset>;
      })}
      <label className="admin-ai-check"><input type="checkbox" checked={draft.weeklyCatalog} disabled={Boolean(busy)}
        onChange={event => setDraft({ ...draft, weeklyCatalog: event.target.checked })} /> Revisar el catálogo cada lunes</label>
      {isDirty && <p>Se verifican los modelos nuevos antes de activar la configuración.</p>}
      {changedWorkflows.length > 0 && <p>Funciones afectadas: {changedWorkflows.map(workflow => aiWorkflowNames[workflow]).join(', ')}.</p>}
      <div className="admin-ai-actions">
        <button type="button" className="btn-primary touch-manipulation" disabled={!isDirty || Boolean(busy)} onClick={() => publish()}>Probar y activar</button>
        <button type="button" className="btn-secondary touch-manipulation" disabled={!active?.canRestore || Boolean(busy)} onClick={() => publish(true)}>Restaurar versión anterior</button>
        <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={loadPolicy}>Volver a cargar</button>
      </div>
    </section>}

    <section aria-label="Sugerencias del catálogo">
      <h2>Revisión del catálogo</h2>
      <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={analyze}>Analizar catálogo</button>
      {report && <><small>Generado el {versionDate(report.createdAt)} · {report.source === 'ai' ? 'Con IA' : 'Reglas de inventario'}</small>
        {report.items.length === 0 ? <p>Sin observaciones en esta revisión.</p> : <ul>{report.items.map(item => <li key={item.id}>
          <Link to={`/admin/editar/${item.id}`} onClick={event => {
            if (onNavigate && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
              event.preventDefault(); onNavigate(`/admin/editar/${item.id}`);
            }
          }}>{item.vehicle}</Link><p>{item.issue}. {item.suggestion}</p>
        </li>)}</ul>}</>}
    </section>

    <section aria-label="Consumo de IA">
      <h2>Consumo de IA</h2>
      <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={loadUsage}>Consultar últimos 30 días</button>
      {usage && (usage.length ? <div className="admin-ai-table"><table>
        <thead><tr>{['Día', 'Función', 'Modelo', 'Resultado', 'Intentos', 'Respaldos', 'Entrada', 'Salida', 'Audio (s)', 'Tiempo (ms)', 'Primer texto (ms)'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{usage.map((row, index) => <tr key={`${row.day}-${row.workflow}-${row.model}-${index}`}>
          <td>{row.day}</td><td>{aiWorkflowNames[row.workflow]}</td><td>{row.provider}/{row.model}</td>
          <td>{row.outcome}{row.status_code ? ` (${row.status_code})` : ''}</td><td>{row.attempts}</td><td>{row.fallbacks}</td>
          <td>{row.input_tokens ?? '—'}</td><td>{row.output_tokens ?? '—'}</td><td>{row.audio_seconds ?? '—'}</td>
          <td>{row.avg_ms}</td><td>{row.avg_first_ms ?? '—'}</td>
        </tr>)}</tbody>
      </table></div> : <p>Todavía no hay registros de consumo.</p>)}
    </section>
    {busy && <p role="status">Procesando {busy}…</p>}
    {error && <div role="alert"><p>{error}</p>{!active && <button type="button" className="btn-secondary" onClick={loadPolicy}>Reintentar</button>}</div>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}
