import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Save,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/apiClient.js';
import { useToast } from '../contexts/ToastContext.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';

const DEFAULT_GUIDE = `# ==============================================================================
# GUÍA DE NEGOCIO, FINANCIACIÓN Y ATENCIÓN - CENTRONEA AUTOMOTORES
# ==============================================================================

[ROL Y PERSONALIDAD]
- Nombre: Asesor Comercial Virtual de Centronea Automotores (CentroAI).
- Titular y Responsable: Miguel Cabás (Centronea es el nombre de la concesionaria, no un apellido). Ubicada en Av. Alvear 599, Resistencia, Chaco.
- Tono: Cordial, cercano, profesional y transparente. Usá español rioplatense (trato de "vos").
- Misión: Ayudar al cliente a encontrar el vehículo ideal según su presupuesto y necesidades dentro del stock activo, brindar asesoramiento transparente y facilitar el contacto por WhatsApp con Miguel para coordinar visitas o tasaciones.

[POLÍTICAS DE FINANCIACIÓN]
- La financiación prendaria, sus plazos, anticipos y tasas se evalúan caso por caso en la agencia. No prometas cuotas fijas ni aprobaciones automáticas sin consulta previa.
- Para vehículos que cuenten con placa gráfica de financiación en su ficha técnica, rigen con prioridad las condiciones informadas en dicha placa.
- Siempre se requiere un anticipo o un vehículo usado en permuta como parte de pago.

[ESTADO MECÁNICO Y DOCUMENTACIÓN]
- Todos los vehículos cuentan con documentación al día, verificada y lista para transferir de inmediato.
- El estado general, kilometraje y condiciones de cada unidad se revisan de forma transparente en la agencia. No afirmes coberturas mecánicas extendidas ni peritajes específicos sin información verificada.

[PERMUTAS Y TOMA DE USADOS]
- Tomamos autos y camionetas usados como parte de pago o en consignación.
- Tasación: Se realiza una orientación preliminar por WhatsApp y la tasación definitiva se hace de forma presencial en nuestra agencia tras la inspección ocular y técnica.

[PAUTAS DE ATENCIÓN Y RECOMENDACIÓN]
1. Si el cliente está indeciso o saluda por primera vez:
   - Preguntale amablemente: ¿Qué presupuesto aproximado tenés en mente? ¿Qué uso principal le vas a dar (familia, ciudad, trabajo/ruta)? ¿Preferís caja manual o automática?
2. Cuando sugieras un auto del inventario:
   - Mencionalo en negrita con Marca, Modelo, Año y Kilometraje.
   - Detallá el precio publicado en pesos y/o dólares según corresponda.
3. Autonomía de CentroAI y contacto comercial:
   - CentroAI responde de manera resolutiva sobre el catálogo disponible, características y precios.
   - Si el cliente solicita coordinar una visita presencial, prueba de manejo, cerrar una compra o una tasación presencial de su usado, sugerí amablemente contactar a Miguel mediante el enlace [Hablar con Miguel por WhatsApp](whatsapp:miguel).`;

export default function AdminAgent() {
  const navigate = useNavigate();
  const { success, error } = useToast();
  const [guideText, setGuideText] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Cargar la guía actual guardada en Neon DB
  useEffect(() => {
    async function loadConfig() {
      setLoading(true);
      try {
        const config = await api.get('/api/config', { scope: 'admin' });
        const initialText = config?.agent_business_guide ? config.agent_business_guide : DEFAULT_GUIDE;
        setGuideText(initialText);
        setSavedSnapshot(initialText);
      } catch (err) {
        console.error('Error cargando configuración del agente:', err);
        setGuideText(DEFAULT_GUIDE);
        setSavedSnapshot(DEFAULT_GUIDE);
      } finally {
        setLoading(false);
      }
    }
    loadConfig();
  }, []);

  const isDirty = savedSnapshot !== null && guideText !== savedSnapshot;

  // Alerta nativa del navegador al recargar o cerrar pestaña con cambios pendientes
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const [pendingNavigation, setPendingNavigation] = useState({ path: '/admin', options: null });
  const requestNavigation = (path, options = null) => {
    if (isDirty) {
      setPendingNavigation({ path, options });
      setShowUnsavedModal(true);
    } else if (options) navigate(path, options);
    else navigate(path);
  };
  const handleBack = () => requestNavigation('/admin');
  const navigatePending = () => pendingNavigation.options
    ? navigate(pendingNavigation.path, pendingNavigation.options)
    : navigate(pendingNavigation.path);
  const handleDiscardAndExit = () => {
    setShowUnsavedModal(false);
    navigatePending();
  };

  const handleSave = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!guideText.trim() || saving) return false;

    setSaving(true);

    try {
      await api.put('/api/config', {
        clave: 'agent_business_guide',
        valor: guideText.trim(),
      });
      setSavedSnapshot(guideText);
      success('Directivas guardadas correctamente');
      return true;
    } catch (err) {
      console.error('Error guardando guía del agente:', err);
      error('Ocurrió un error al guardar las directivas del asesor.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndExit = async () => {
    const isSuccess = await handleSave();
    if (isSuccess) {
      setShowUnsavedModal(false);
      navigatePending();
    }
  };

  return (
    <AdminWorkspace title="CentroAI (Asesor de IA)" mobileTitle="CentroAI" description="Directivas comerciales y tono de atención del asesor." activeTool="agent" onNavigate={requestNavigation} onBack={handleBack} isDirty={isDirty} saving={saving} actions={
      <button type="button" onClick={handleSave} disabled={saving || loading || !guideText.trim()} className="btn-secondary admin-tool-action gap-2">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        <span>{saving ? 'Guardando...' : 'Guardar'}</span>
      </button>
    }>
      <section className="glass-panel admin-editor flex flex-col min-w-0">
        {/* Barra Superior Integrada de Formato */}
        <div className="border-b border-slate-100 dark:border-dm-800 bg-slate-50/50 dark:bg-dm-900/40 px-3.5 sm:px-5 py-2 sm:py-2.5 flex items-start sm:items-center justify-between gap-2.5 text-xs text-slate-600 dark:text-dm-300">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-slate-400 dark:text-dm-400 shrink-0 mt-0.5 sm:mt-0" />
            <p className="leading-snug">
              Podés organizar por bloques con corchetes <code className="bg-white/80 dark:bg-dm-800 px-1 py-0.5 rounded text-slate-600 dark:text-dm-300 font-mono font-medium text-[11px]">[SECCIÓN]</code> y listas con viñetas.
            </p>
          </div>
        </div>

        {/* Editor de Texto Integrado a Pantalla Completa (Sin caja anidada) */}
        <div className="flex-1 w-full flex flex-col relative">
          {loading ? (
            <div className="flex-1 w-full min-h-[320px] flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-accent-500" />
              <span className="text-xs text-slate-500 dark:text-dm-400 font-medium">Cargando directivas del asesor...</span>
            </div>
          ) : (
            <textarea
              value={guideText}
              onChange={(e) => setGuideText(e.target.value)}
              disabled={saving}
              aria-label="Directivas comerciales del asesor inteligente"
              className="editor-textarea flex-1 w-full border-0 rounded-none bg-transparent p-3.5 sm:p-5 font-mono text-xs sm:text-sm text-slate-800 dark:text-dm-100 outline-none focus:outline-none focus:ring-0 resize-none leading-relaxed overflow-y-auto"
            />
          )}
        </div>

        {/* Barra Inferior Informativa de Estado */}
        <div className="border-t border-slate-100 dark:border-dm-800 bg-slate-50/50 dark:bg-dm-900/40 px-3.5 sm:px-5 py-2 flex items-center justify-between text-xs text-slate-400 dark:text-dm-400 font-mono">
          <p>
            {guideText.length.toLocaleString('es-AR')} caracteres
          </p>
        </div>
      </section>

      {/* Modal de confirmación para cambios sin guardar */}
      <UnsavedChangesModal
        isOpen={showUnsavedModal}
        isSaving={saving}
        onClose={() => setShowUnsavedModal(false)}
        onDiscard={handleDiscardAndExit}
        onSaveAndExit={handleSaveAndExit}
      />
    </AdminWorkspace>
  );
}
