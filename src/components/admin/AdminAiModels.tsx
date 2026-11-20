import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Ref } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, AudioLines, CarFront, ChevronDown, CircleAlert, Image, Loader2, MessageCircle, RefreshCw, Save, SlidersHorizontal } from 'lucide-react';
import { api, ApiError } from '../../lib/apiClient.js';
import { aiCapability, aiProfileNames, aiWorkflowNames, modelKey, profileIdSchema, workflowSchema } from '../../../shared/aiPolicy.js';
import type { AiPolicy, AiProfile, AiUsageDay, AiWorkflow, CatalogReport, ModelListing, PolicyRevision } from '../../../shared/aiPolicy.js';
import './admin-ai-models.css';

const viewParams = { scope: 'admin' } as const;
const policyView = '/api/config';
function failure(error: unknown) { return error instanceof Error ? error.message : 'No se pudo completar la operación.'; }
const tasks = [
  { title: 'Atención al cliente', icon: MessageCircle, workflows: ['chat', 'voiceChat', 'chatDictation'] },
  { title: 'Carga y edición de autos', icon: CarFront, workflows: ['parse', 'adminDictation', 'voiceParse'] },
  { title: 'Fotos e inventario', icon: Image, workflows: ['vision', 'catalog'] },
] satisfies { title: string; icon: typeof CarFront; workflows: AiWorkflow[] }[];
const taskDescriptions: Record<AiWorkflow, string> = {
  chat: 'Responde las consultas que escriben en el sitio.',
  voiceChat: 'Genera la respuesta que se lee en voz alta.',
  chatDictation: 'Pasa a texto lo que dicta el cliente.',
  parse: 'Completa la ficha con instrucciones escritas.',
  adminDictation: 'Pasa a texto lo que dictás al editar.',
  voiceParse: 'Convierte el texto dictado en cambios para la ficha.',
  vision: 'Lee los datos de una foto de financiación.',
  catalog: 'Redacta sugerencias para mejorar las publicaciones.',
};
const providerName = { google: 'Gemini', groq: 'Groq' };
const profileNames = { ...aiProfileNames, groqChat: 'Alternativo para chat', groqDraft: 'Alternativo para fichas' };
const actionLabels: Record<string, string> = {
  modelos: 'Buscando modelos disponibles…', configuración: 'Verificando y guardando…',
  consumo: 'Cargando consumo…', informe: 'Analizando catálogo…',
};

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
  const [conflict, setConflict] = useState(false);
  const [loading, setLoading] = useState(true);
  const actionLock = useRef(false);
  const isDirty = Boolean(active && draft && JSON.stringify(active.policy) !== JSON.stringify(draft));
  useEffect(() => onDirtyChange?.(isDirty), [onDirtyChange, isDirty]);
  useEffect(() => onBusyChange?.(busy === 'configuración'), [onBusyChange, busy]);

  useEffect(() => {
    let current = true;
    api.get<PolicyRevision>(policyView, { ...viewParams, view: 'ai-policy' }).then(value => {
      if (current) { setActive(value); setDraft(value.policy); }
    }).catch(error => { if (current) setError(failure(error)); })
      .finally(() => { if (current) setLoading(false); });
    api.get<ModelListing[]>(policyView, { ...viewParams, view: 'ai-models' })
      .then(value => { if (current) setListings(previous => previous.length ? previous : value); }).catch(() => {});
    api.get<CatalogReport | null>(policyView, { ...viewParams, view: 'ai-report' })
      .then(value => { if (current) setReport(value); }).catch(() => {});
    return () => { current = false; };
  }, []);

  async function run(action: string, work: () => Promise<void>) {
    if (actionLock.current) return false;
    actionLock.current = true;
    setBusy(action); setError(''); setNotice('');
    try { await work(); return true; }
    catch (error) {
      if (action === 'configuración' && error instanceof ApiError && error.status === 409) setConflict(true);
      setError(failure(error));
      return false;
    } finally {
      actionLock.current = false;
      setBusy('');
    }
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
    setActive(response); setDraft(response.policy); setConflict(false);
    setNotice(restore ? 'Configuración anterior restaurada.' : 'Configuración de modelos activada.');
  });
  useImperativeHandle(ref, () => ({ save: () => isDirty ? publish() : Promise.resolve(true) }));
  const loadPolicy = () => run('carga', async () => {
    const value = await api.get<PolicyRevision>(policyView, { ...viewParams, view: 'ai-policy' });
    setActive(value); setDraft(value.policy); setConflict(false);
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
  const selectable = listings.filter(result => !result.unavailable).flatMap(result => result.models);
  const changedWorkflows = active && draft ? workflowSchema.options.filter(workflow => {
    const chain = (policy: AiPolicy) => policy.routes[workflow].map(profile => modelKey(policy.profiles[profile])).join(',');
    return chain(active.policy) !== chain(draft);
  }) : [];
  const versionDate = (date: string) => new Date(date).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });

  return <div className="admin-ai-models">
    <header className="admin-ai-intro">
      <div>
        <h2>Modelos por tarea</h2>
        <p>Elegí qué modelo actúa primero. Si falla, CentroAI prueba los respaldos en orden.</p>
      </div>
      {active && <span className="admin-ai-state" data-dirty={isDirty}>{isDirty ? 'Cambios sin guardar' : 'Configuración activa'}</span>}
    </header>

    {loading && <p role="status">Cargando configuración…</p>}
    {!loading && !active && <button type="button" className="btn-secondary" disabled={Boolean(busy)} onClick={loadPolicy}>Reintentar carga</button>}

    {draft && <div className="admin-ai-tasks">
      {tasks.map(({ title, icon: Icon, workflows }) => <section key={title} className="admin-ai-task-group" aria-label={title}>
        <h3><Icon size={19} aria-hidden="true" />{title}</h3>
        {workflows.map(workflow => {
          const chain = draft.routes[workflow];
          const main = draft.profiles[chain[0]];
          const changed = changedWorkflows.includes(workflow);
          const canUse = (profile: AiProfile) => {
            const option = available.find(item => modelKey(item) === modelKey(draft.profiles[profile]));
            return option ? option.capabilities.includes(aiCapability[workflow]) : chain.includes(profile);
          };
          const slots = Math.min(workflow === 'catalog' ? 2 : 4, chain.length + 1);
          return <details key={workflow} className="admin-ai-task">
            <summary>
              <span><strong>{aiWorkflowNames[workflow]}</strong><small>{taskDescriptions[workflow]}</small></span>
              <span className="admin-ai-current">
                <small>{changed ? 'Principal propuesto' : 'Principal'} · {providerName[main.provider]}</small>
                <span>{main.id}</span>
                {chain.length > 1 && <small>{chain.length - 1} {chain.length === 2 ? 'respaldo' : 'respaldos'}</small>}
              </span>
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <fieldset disabled={Boolean(busy)} className="admin-ai-model-grid">
              <legend className="sr-only">Orden de modelos para {aiWorkflowNames[workflow]}</legend>
              {Array.from({ length: slots }, (_, index) => {
                const label = index === 0 ? 'Principal' : `Respaldo ${index}`;
                return <label key={label}>{label}
                  <select aria-label={`${aiWorkflowNames[workflow]} · ${label}`} value={chain[index] || ''}
                    onChange={event => setRoute(workflow, index, event.target.value as AiProfile | '')}>
                    {index > 0 && <option value="">{index === chain.length ? 'Agregar respaldo' : 'Quitar respaldo'}</option>}
                    {profileIdSchema.options.map(profile => <option key={profile} value={profile}
                      disabled={chain[index] !== profile && (!canUse(profile) || (index >= chain.length && chain.includes(profile)))}>
                      {profileNames[profile]} · {draft.profiles[profile].id}
                    </option>)}
                  </select>
                </label>;
              })}
            </fieldset>
          </details>;
        })}
      </section>)}
    </div>}

    {draft && <details className="admin-ai-panel">
      <summary><SlidersHorizontal size={19} aria-hidden="true" /><span><strong>Editar perfiles de modelos</strong>
        <small>Un perfil puede usarse en varias tareas.</small></span><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="admin-ai-panel-body">
      <div className="admin-ai-actions">
        <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={updateModels}><RefreshCw size={16} aria-hidden="true" />Actualizar modelos</button>
        {listings.map(({ provider, unavailable }) => <span key={provider} className="admin-ai-state" data-unavailable={unavailable}>
          {providerName[provider]} · {unavailable ? 'No disponible' : 'Disponible'}
        </span>)}
      </div>
      <fieldset disabled={Boolean(busy)} className="admin-ai-model-grid">
        <legend className="sr-only">Modelos por perfil</legend>
        {profileIdSchema.options.map(profile => {
          const model = draft.profiles[profile];
          const usedBy = workflowSchema.options.filter(workflow => draft.routes[workflow].includes(profile));
          const compatible = selectable.filter(item => usedBy.every(workflow => item.capabilities.includes(aiCapability[workflow])));
          const options = compatible.some(item => modelKey(item) === modelKey(model)) ? compatible
            : [{ ...model, label: model.id }, ...compatible];
          return <label key={profile}>{profileNames[profile]}
            <select aria-label={profileNames[profile]} value={modelKey(model)} onChange={event => {
              const selected = compatible.find(option => modelKey(option) === event.target.value);
              if (selected) setDraft({ ...draft, profiles: { ...draft.profiles, [profile]: { provider: selected.provider, id: selected.id } } });
            }}>{options.map(option => <option key={modelKey(option)} value={modelKey(option)}>{providerName[option.provider]} · {option.label}{option.id.endsWith('-latest') ? ' (alias)' : ''}</option>)}</select>
            <small>{usedBy.length ? usedBy.map(workflow => aiWorkflowNames[workflow]).join(' · ') : 'Sin tareas asignadas'}</small>
          </label>;
        })}
      </fieldset>
      </div>
    </details>}

    <div className="admin-ai-save" aria-label="Guardar cambios de modelos">
      {busy && <p role="status" className="admin-ai-feedback"><Loader2 size={17} className="animate-spin" aria-hidden="true" />{actionLabels[busy] ?? 'Cargando configuración…'}</p>}
      {error && <p role="alert" className="admin-ai-feedback admin-ai-error"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {isDirty && <p>{changedWorkflows.length ? `Funciones afectadas: ${changedWorkflows.map(workflow => aiWorkflowNames[workflow]).join(', ')}.` : 'Tenés cambios pendientes.'}</p>}
      <div className="admin-ai-actions">
        {active && <button type="button" className="btn-primary touch-manipulation" disabled={!isDirty || Boolean(busy) || conflict} onClick={() => publish()}>
          <Save size={17} aria-hidden="true" />Probar y activar
        </button>}
        {isDirty && active && !conflict && <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)}
          onClick={() => { setDraft(active.policy); setError(''); }}>Descartar borrador</button>}
        {conflict && <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={loadPolicy}>
          Descartar borrador y cargar versión actual
        </button>}
        {active?.canRestore && !isDirty && !conflict && <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={() => publish(true)}>Restaurar versión anterior</button>}
      </div>
    </div>

    <details className="admin-ai-panel">
      <summary><CarFront size={19} aria-hidden="true" /><span><strong>Revisión del catálogo</strong><small>Detectá fichas que necesitan atención.</small></span><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="admin-ai-panel-body">
      {draft && <label className="admin-ai-check"><input type="checkbox" checked={draft.weeklyCatalog} disabled={Boolean(busy)}
        onChange={event => setDraft({ ...draft, weeklyCatalog: event.target.checked })} /> Revisar el catálogo cada lunes</label>}
      <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={analyze}>Analizar catálogo</button>
      {report && <><small>Generado el {versionDate(report.createdAt)} · {report.source === 'ai' ? 'Con IA' : 'Reglas de inventario'}</small>
        {report.items.length === 0 ? <p>Sin observaciones en esta revisión.</p> : <ul>{report.items.map(item => <li key={item.id}>
          <Link to={`/admin/editar/${item.id}`} onClick={event => {
            if (onNavigate && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
              event.preventDefault(); onNavigate(`/admin/editar/${item.id}`);
            }
          }}>{item.vehicle} <ArrowRight size={14} aria-hidden="true" /></Link><p>{item.issue}. {item.suggestion}</p>
        </li>)}</ul>}</>}
      </div>
    </details>

    <details className="admin-ai-panel">
      <summary><AudioLines size={19} aria-hidden="true" /><span><strong>Consumo de IA</strong><small>Consultá solicitudes, errores y tokens.</small></span><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="admin-ai-panel-body">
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
      </div>
    </details>
  </div>;
}
