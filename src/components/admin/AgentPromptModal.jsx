import { useState, useEffect } from 'react';
import { api } from '../../lib/apiClient.js';
import { Bot, Sparkles, RotateCcw, Save, X, CheckCircle2, AlertCircle } from 'lucide-react';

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
      onSaved?.('Guía del Asesor Virtual guardada exitosamente en Neon DB.');
      setTimeout(() => {
        onClose?.();
      }, 1200);
    } catch (err) {
      console.error('Error guardando guía en Neon DB:', err);
      setNotice('error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    if (window.confirm('¿Seguro que querés restablecer el texto con la plantilla por defecto?')) {
      setGuideText(DEFAULT_GUIDE);
      setNotice(null);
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
      <div className="relative w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Encabezado */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-dm-800 flex items-center justify-between bg-slate-50 dark:bg-dm-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h3 id="agent-prompt-modal-title" className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                Configurar Asesor Virtual (IA)
                <span className="text-xs bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-normal px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-500" /> Neon DB
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-dm-400">
                Editá las reglas de venta, financiación y el tono. Se guarda directamente en la base de datos.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar ventana"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dm-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo del Modal con Textarea */}
        <form onSubmit={handleSave} className="flex-1 flex flex-col overflow-hidden p-6 gap-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-dm-400">
            <span>
              💡 Podés agregar secciones entre corchetes como <code className="bg-slate-100 dark:bg-dm-800 px-1 py-0.5 rounded">[SECCIÓN]</code> y listas con guiones.
            </span>
            <button
              type="button"
              onClick={handleResetDefault}
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-dm-300 hover:text-sky-600 dark:hover:text-sky-400 font-medium transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restablecer plantilla
            </button>
          </div>

          <div className="flex-1 min-h-[320px] sm:min-h-[380px] relative">
            {loading ? (
              <div className="w-full h-full flex items-center justify-center bg-slate-50 dark:bg-dm-900 rounded-xl border border-slate-200 dark:border-dm-800">
                <span className="text-sm text-slate-500">Cargando guía desde Neon DB...</span>
              </div>
            ) : (
              <textarea
                value={guideText}
                onChange={(e) => setGuideText(e.target.value)}
                disabled={saving}
                rows={16}
                placeholder="Escribí aquí las reglas del negocio..."
                className="w-full h-full font-mono text-xs sm:text-sm bg-slate-50 dark:bg-dm-900 border border-slate-300 dark:border-dm-800 rounded-xl p-4 text-slate-800 dark:text-dm-100 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent resize-none leading-relaxed"
              />
            )}
          </div>

          {/* Avisos de estado */}
          {notice === 'success' && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>¡La guía se actualizó en Neon DB! La IA ya responderá con estos nuevos parámetros.</span>
            </div>
          )}

          {notice === 'error' && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Hubo un error al guardar en la base de datos. Verificá tu conexión e intentá de nuevo.</span>
            </div>
          )}

          {/* Barra inferior de acciones */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-dm-800">
            <span className="text-xs text-slate-400 dark:text-dm-500">
              {guideText.length.toLocaleString('es-AR')} caracteres
            </span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-100 dark:hover:bg-dm-800 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || loading || !guideText.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-600/20 transition disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Guardando en Neon...' : 'Guardar en Base de Datos'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
