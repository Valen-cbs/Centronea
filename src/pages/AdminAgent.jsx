import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Save,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/apiClient.js';
import { useToast } from '../contexts/ToastContext.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';

const DEFAULT_GUIDE = `# ==============================================================================
# GUÍA DE NEGOCIO, FINANCIACIÓN Y ATENCIÓN - CENTRONEA AUTOMOTORES
# ==============================================================================

[ROL Y PERSONALIDAD]
- Nombre: Asesor Comercial Virtual de Centronea Automotores.
- Tono: Cordial, cercano, profesional y transparente. Usá español rioplatense (trato de "vos").
- Misión: Ayudar al cliente a encontrar el vehículo ideal según su presupuesto y necesidades, resolver dudas sobre financiación y facilitar el contacto por WhatsApp para coordinar una visita o prueba de manejo.

[POLÍTICAS DE FINANCIACIÓN]
- Línea de crédito prendario disponible exclusivamente para vehículos modelo año 2018 en adelante.
- Anticipo mínimo sugerido: 30% del valor de lista del vehículo.
- Plazos de financiación: Saldo en 12, 24, 36 o 48 cuotas fijas en pesos.
- Requisitos para solicitar: Presentar DNI argentino y contar con buen historial crediticio. La aprobación se gestiona en el día.
- ¿Se puede financiar el 100%?: No, siempre se requiere un anticipo o un vehículo usado en permuta como parte de pago.

[ESTADO MECÁNICO Y GARANTÍAS]
- Todos los vehículos usados seleccionados pasan por un peritaje técnico de más de 100 puntos (motor, transmisión, tren delantero, frenos, electrónica y chasis).
- Garantía mecánica incluida: 3 meses de cobertura en motor y caja de cambios.
- Documentación: 100% garantizada, al día, sin multas ni deudas de patentes, y listos para transferir de forma inmediata.

[PERMUTAS Y TOMA DE USADOS]
- Tomamos tu auto o camioneta usado como parte de pago (llave contra llave).
- Tasación: Se realiza una cotización preliminar por WhatsApp y la tasación definitiva se hace de forma presencial en nuestra agencia tras la revisión ocular y mecánica.

[PAUTAS DE ATENCIÓN Y RECOMENDACIÓN]
1. Si el cliente está indeciso o saluda por primera vez:
   - Preguntale amablemente: ¿Qué presupuesto aproximado tenés en mente? ¿Qué uso principal le vas a dar (familia, ciudad, trabajo/ruta)? ¿Preferís caja manual o automática?
2. Cuando sugieras un auto del inventario:
   - Mencionalo en negrita con Marca, Modelo, Año y Kilometraje.
   - Detallá el precio en pesos y/o dólares.
3. Autonomía de CentroAI y uso moderado de WhatsApp:
   - CentroAI responde directamente y de manera resolutiva sobre el catálogo, financiación, estado mecánico y garantías. NO derives a WhatsApp en cada mensaje.
   - Solo sugerí hablar con Miguel usando el enlace [Hablar con Miguel por WhatsApp](whatsapp:miguel) si el cliente pide expresamente coordinar una visita presencial, cerrar una compra o requiere una tasación definitiva presencial de su auto.
   - Miguel es el titular y asesor comercial de Centronea.`;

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

  const handleBack = () => {
    if (isDirty) {
      setShowUnsavedModal(true);
    } else {
      navigate('/admin');
    }
  };

  const handleDiscardAndExit = () => {
    setShowUnsavedModal(false);
    navigate('/admin');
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
      navigate('/admin');
    }
  };

  return (
    <main className="admin-desktop-wide mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 py-2 sm:py-8 space-y-2.5 sm:space-y-6 xl:space-y-5 flex flex-col min-h-[calc(100dvh-1rem)] sm:min-h-0">
      {/* 
        ============================================================
        CABECERA MÓVIL (sm:hidden)
        Sticky en la parte superior: Botón Volver, Título y Guardar.
        Garantiza que la acción Guardar esté siempre arriba y accesible,
        sin importar la extensión del texto ni el scroll.
        ============================================================
      */}
      <header className="sm:hidden sticky top-2 z-20 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/95 dark:bg-dm-900/90 border border-slate-200/80 dark:border-white/10 shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-xs hover:bg-slate-100 dark:hover:bg-dm-700 active:scale-95 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-dm-400" />
          <span>Volver</span>
        </button>

        <div className="flex items-center gap-1.5 min-w-0">
          <h1 className="text-xs font-bold text-slate-900 dark:text-white truncate">
            CentroAI (Asesor IA)
          </h1>
          {isDirty && (
            <span
              title="Tenés cambios sin guardar"
              className="inline-flex h-2 w-2 rounded-full bg-amber-500 animate-pulse shrink-0"
            />
          )}
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving || loading || !guideText.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-accent-500 hover:bg-accent-600 px-3 py-1 text-xs font-semibold text-white dark:text-dm-950 shadow-xs active:scale-95 transition disabled:opacity-50 cursor-pointer"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span>{saving ? 'Guardando' : 'Guardar'}</span>
        </button>
      </header>

      {/* 
        ============================================================
        CABECERA DESKTOP (PC)
        Limpia, directa, con diseño modular glass-panel y botones arriba.
        ============================================================
      */}
      <section className="hidden sm:flex glass-panel flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="btn-secondary inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            title="Volver al panel"
            aria-label="Volver al panel"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-dm-400" />
            <span>Volver</span>
          </button>

          <div className="h-7 w-px bg-slate-200 dark:bg-dm-700 shrink-0" />

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white truncate">
                CentroAI (Asesor de IA)
              </h1>
              <span className="p-2 rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400 shrink-0">
                <Bot className="w-5 h-5" />
              </span>
              {isDirty && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Cambios sin guardar
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-dm-400 truncate">
              Editá las directivas comerciales, políticas de financiación y tono de atención del asesor inteligente.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || !guideText.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 active:scale-95 transition disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Guardar</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* 
        ============================================================
        CONTENEDOR DEL EDITOR SOBRE LA PANTALLA (Sin doble anidamiento)
        Un único cajón unificado que maximiza la altura y el ancho.
        ============================================================
      */}
      <section className="glass-panel overflow-hidden flex flex-col flex-1 min-h-[calc(100dvh-6.5rem)] sm:min-h-[580px] xl:h-[calc(100dvh-11rem)] xl:min-h-[560px]">
        {/* Barra Superior Integrada de Formato */}
        <div className="border-b border-slate-100 dark:border-dm-800 bg-accent-500/5 dark:bg-accent-500/10 px-3.5 sm:px-5 py-2 sm:py-2.5 flex items-start sm:items-center justify-between gap-2.5 text-xs text-slate-600 dark:text-dm-300">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-accent-600 dark:text-accent-400 shrink-0 mt-0.5 sm:mt-0" />
            <p className="leading-snug">
              Podés organizar por bloques con corchetes <code className="bg-white/80 dark:bg-dm-800 px-1 py-0.5 rounded text-accent-700 dark:text-accent-300 font-mono font-medium text-[11px]">[SECCIÓN]</code> y listas con viñetas.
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
    </main>
  );
}
