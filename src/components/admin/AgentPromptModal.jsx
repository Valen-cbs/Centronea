import { useState, useEffect } from 'react';
import { api } from '../../lib/apiClient.js';
import { Bot, Save, X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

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

export default function AgentPromptModal({ onClose, onSaved }) {
  const [guideText, setGuideText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null); // 'success' | 'error' | null

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  // Cargar la guía actual guardada en Neon DB
  useEffect(() => {
    async function loadConfig() {
      setLoading(true);
      try {
        const config = await api.get('/api/config', { scope: 'admin' });
        if (config?.agent_business_guide) {
          setGuideText(config.agent_business_guide);
        } else {
          setGuideText(DEFAULT_GUIDE);
        }
      } catch (err) {
        console.error('Error cargando configuración del agente:', err);
        setGuideText(DEFAULT_GUIDE);
      } finally {
        setLoading(false);
      }
    }
    loadConfig();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!guideText.trim() || saving) return;

    setSaving(true);
    setNotice(null);

    try {
      await api.put('/api/config', {
        clave: 'agent_business_guide',
        valor: guideText.trim(),
      });
      setNotice('success');
      onSaved?.('Guía del Asesor Virtual guardada exitosamente.');
      setTimeout(() => {
        onClose?.();
      }, 1200);
    } catch (err) {
      console.error('Error guardando guía:', err);
      setNotice('error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-prompt-modal-title"
    >
      {/* Fondo oscuro con blur */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={() => !saving && onClose?.()}
      />

      {/* Ventana Modal */}
      <div className="relative w-full max-w-3xl max-h-[92vh] rounded-2xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Encabezado con Guardar Arriba */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-dm-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-dm-900/50">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-accent-500/10 border border-accent-500/20 flex items-center justify-center text-accent-600 dark:text-accent-400 shrink-0">
              <Bot className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="agent-prompt-modal-title" className="text-sm sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
                Configurar Asesor Virtual (CentroAI)
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-dm-400 truncate hidden sm:block">
                Editá las reglas de venta, financiación y el tono.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading || !guideText.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent-500 hover:bg-accent-600 px-3 sm:px-4 py-1.5 text-xs font-semibold text-white dark:text-dm-950 shadow-sm active:scale-95 transition disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="hidden sm:inline">Guardando...</span>
                  <span className="sm:hidden">Guardando</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Cerrar ventana"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dm-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Cuerpo del Modal con Textarea */}
        <form onSubmit={handleSave} className="flex-1 flex flex-col overflow-y-auto p-4 sm:p-6 gap-3 sm:gap-4">
          <div className="text-xs text-slate-500 dark:text-dm-400">
            <span>
              💡 Podés agregar secciones entre corchetes como <code className="bg-slate-100 dark:bg-dm-800 px-1 py-0.5 rounded font-mono text-accent-700 dark:text-accent-300 font-medium">[SECCIÓN]</code> y listas con guiones.
            </span>
          </div>

          <div className="flex-1 min-h-[260px] sm:min-h-[380px] relative">
            {loading ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-slate-50 dark:bg-dm-900 rounded-xl border border-slate-200 dark:border-dm-800">
                <Loader2 className="w-6 h-6 animate-spin text-accent-500" />
                <span className="text-xs text-slate-500">Cargando guía...</span>
              </div>
            ) : (
              <textarea
                value={guideText}
                onChange={(e) => setGuideText(e.target.value)}
                disabled={saving}
                rows={14}
                placeholder="Escribí aquí las reglas del negocio..."
                className="editor-textarea w-full h-full font-mono text-xs sm:text-sm bg-slate-50 dark:bg-dm-900 border border-slate-300 dark:border-dm-800 rounded-xl p-3 sm:p-4 text-slate-800 dark:text-dm-100 focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-accent-500 resize-none leading-relaxed"
              />
            )}
          </div>

          {/* Avisos de estado */}
          {notice === 'success' && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>¡La guía se actualizó correctamente! La IA ya responderá con estos nuevos parámetros.</span>
            </div>
          )}

          {notice === 'error' && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Hubo un error al guardar. Verificá tu conexión e intentá de nuevo.</span>
            </div>
          )}

          {/* Barra inferior de acciones */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-dm-800">
            <span className="text-xs text-slate-400 dark:text-dm-500 font-mono">
              {guideText.length.toLocaleString('es-AR')} caracteres
            </span>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-100 dark:hover:bg-dm-800 transition disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || loading || !guideText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent-500 hover:bg-accent-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 transition disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
