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
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState('');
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
      .then(value => { if (current) setListings(value); }).catch(error => { if (current) setDirectoryError(failure(error)); })
      .finally(() => { if (current) setDirectoryLoading(false); });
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
    setListings([]);
    setDirectoryError('');
    try {
      setListings(await api.get<ModelListing[]>(policyView, { ...viewParams, view: 'ai-models', refresh: 1 }));
    } catch (error) {
      setDirectoryError(failure(error));
    }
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
  const selectable = listings.filter(result => !result.unavailable).flatMap(result => result.models);
  const versionDate = (date: string) => new Date(date).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });

  function renderProfile(profile: AiProfile) {
    if (!draft) return null;
    const model = draft.profiles[profile];
    const usedBy = workflowSchema.options.filter(workflow => draft.routes[workflow].includes(profile));
    const matches = selectable.filter(item => usedBy.every(workflow => item.capabilities.includes(aiCapability[workflow])));
    const selectedListed = matches.some(item => modelKey(item) === modelKey(model));
    return <label key={profile}>
      {profileNames[profile]}
      <select aria-label={profileNames[profile]} value={selectedListed ? modelKey(model) : ''} disabled={!matches.length} onChange={event => {
        const selected = matches.find(item => modelKey(item) === event.target.value);
        if (selected) setDraft({ ...draft, profiles: { ...draft.profiles, [profile]: { provider: selected.provider, id: selected.id } } });
      }}>
        {!selectedListed && <option value="" disabled>{matches.length ? 'Elegí un modelo' : 'Sin modelos disponibles'}</option>}
        {listings.map(({ provider }) => {
          const options = matches.filter(item => item.provider === provider);
          return options.length > 0 && <optgroup key={provider} label={providerName[provider]}>
            {options.map(item => <option key={item.id} value={modelKey(item)}>{item.id}</option>)}
          </optgroup>;
        })}
      </select>
      {!selectedListed && <small>Guardado: {model.id} · {directoryLoading ? 'verificando disponibilidad' : 'fuera de la lista disponible'}</small>}
    </label>;
  }

  return <div className="admin-ai-models">
    <section className="admin-ai-directory" aria-labelledby="ai-model-heading">
      <header className="admin-ai-intro">
        <h2 id="ai-model-heading">Modelos por perfil</h2>
        <button type="button" className="btn-secondary touch-manipulation" disabled={directoryLoading || Boolean(busy)} onClick={updateModels}>
          <RefreshCw size={16} aria-hidden="true" />Buscar modelos nuevos
        </button>
      </header>
      {loading && <p role="status">Cargando configuración…</p>}
      {!loading && !active && <button type="button" className="btn-secondary" onClick={loadPolicy} disabled={Boolean(busy)}>Reintentar carga</button>}
      {draft && <>
        <fieldset className="admin-ai-model-grid admin-ai-primary" disabled={Boolean(busy)}>
          <legend className="sr-only">Perfiles principales</legend>
          {renderProfile('medium')}{renderProfile('powerful')}
        </fieldset>
        <details className="admin-ai-panel">
          <summary><SlidersHorizontal size={18} /><strong>Dictado y perfiles de respaldo</strong><ChevronDown size={17} /></summary>
          <fieldset className="admin-ai-model-grid admin-ai-panel-body" disabled={Boolean(busy)}>
            <legend className="sr-only">Perfiles adicionales</legend>
            {profileIdSchema.options.filter(id => id !== 'medium' && id !== 'powerful').map(renderProfile)}
          </fieldset>
        </details>
      </>}
      <div aria-live="polite" className="admin-ai-directory-status">
        {(directoryLoading || busy === "modelos") && <small>Consultando Gemini y Groq…</small>}
        {directoryError && <small role="alert">Error al cargar los modelos. {directoryError}</small>}
        {listings.map(row => <small key={row.provider}>
          <strong>{providerName[row.provider]}</strong> ·  {row.unavailable ? 'No se pudo consultar el proveedor' : row.provider === 'google'
            ? row.models.length + ' modelos compatibles con el plan gratis'
            : row.models.length + ' modelos compatibles'}
          {!row.unavailable && row.checkedAt && <time dateTime={row.checkedAt}> · Consultado {versionDate(row.checkedAt)}</time>}
        </small>)}
      </div>
    </section>
    {draft && <details className="admin-ai-panel">
      <summary><SlidersHorizontal size={19} /><span><strong>Asignación por tarea</strong><small>Perfil principal y orden de los respaldos.</small></span><ChevronDown size={17} /></summary>
      <div className="admin-ai-tasks admin-ai-panel-body">
      {tasks.map(({ title, icon: Icon, workflows }) => <section key={title} className="admin-ai-task-group" aria-label={title}>
        <h3><Icon size={19} aria-hidden="true" />{title}</h3>
        {workflows.map(workflow => {
          const chain = draft.routes[workflow];
          const canUse = (profile: AiProfile) => {
            return selectable.some(item => modelKey(item) === modelKey(draft.profiles[profile]) &&
              item.capabilities.includes(aiCapability[workflow]));
          };
          const slots = Math.min(workflow === 'catalog' ? 2 : 4, chain.length + 1);
          return <details key={workflow} className="admin-ai-task">
            <summary>
              <strong>{aiWorkflowNames[workflow]}</strong>
              <span className="admin-ai-current">{profileNames[chain[0]]}</span>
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
      </div>
    </details>}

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
    <div className="admin-ai-save" aria-label="Guardar cambios de modelos">
      {busy && <p role="status" className="admin-ai-feedback"><Loader2 size={17} className="animate-spin" aria-hidden="true" />{actionLabels[busy] ?? 'Cargando configuración…'}</p>}
      {error && <p role="alert" className="admin-ai-feedback admin-ai-error"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <div className="admin-ai-actions">
        {active && <button type="button" className="btn-primary touch-manipulation" disabled={!isDirty || Boolean(busy) || conflict} onClick={() => publish()}>
          <Save size={17} aria-hidden="true" />Guardar cambios
        </button>}
        {isDirty && active && !conflict && <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)}
          onClick={() => { setDraft(active.policy); setError(''); }}>Descartar borrador</button>}
        {conflict && <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={loadPolicy}>
          Descartar borrador y cargar versión actual
        </button>}
        {active?.canRestore && !isDirty && !conflict && <button type="button" className="btn-secondary touch-manipulation" disabled={Boolean(busy)} onClick={() => publish(true)}>Restaurar versión anterior</button>}
      </div>
    </div>
  </div>;
}
