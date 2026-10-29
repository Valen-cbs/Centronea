import React, { useMemo } from 'react';
import { motion } from 'framer-motion';

/**
 * NeuralVoiceOrb
 * Orbe neuronal futurista y relumbrante inspirado en ChatGPT Voice y Gemini Live.
 * 
 * Estados:
 * - 'listening': Verde esmeralda y cian, respira suavemente y pulsa con el volumen del micrófono.
 * - 'thinking': Vórtice de plasma cósmico violeta, índigo y fucsia en rotación rápida.
 * - 'speaking': Ondas fluidas orgánicas en azul cielo eléctrico, cian y toques ambarinos, reactivas al audio de CentroAI.
 * - 'idle': Pulso sutil y relajado.
 * 
 * @param {Object} props
 * @param {'idle'|'listening'|'thinking'|'speaking'|'muted'} props.state
 * @param {number} [props.volume=0] - 0.0 a 1.0 (nivel de audio para reactividad en tiempo real)
 * @param {() => void} [props.onClick]
 * @param {number} [props.size=260]
 */
function NeuralVoiceOrb({
  state = 'idle',
  volume = 0,
  onClick,
  size = 260,
}) {
  // Configuración cromática y de efectos según el estado del agente
  const config = useMemo(() => {
    switch (state) {
      case 'listening':
        return {
          glowColor: 'rgba(16, 185, 129, 0.45)', // Emerald
          glowOuter: 'rgba(5, 150, 105, 0.35)',
          coreGradient: 'linear-gradient(135deg, #10b981 0%, #059669 50%, #047857 100%)',
          plasmaGradient: 'conic-gradient(from 180deg at 50% 50%, #10b981, #34d399, #059669, #6ee7b7, #10b981)',
          statusText: 'Tocá para enviar',
          statusDot: 'bg-emerald-400 animate-ping',
          spinSpeed: 'animate-orb-spin',
        };
      case 'thinking':
        return {
          glowColor: 'rgba(245, 158, 11, 0.6)', // Centronea Amber #f59e0b
          glowOuter: 'rgba(251, 191, 36, 0.4)', // Warm Gold #fbbf24
          coreGradient: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 50%, #d97706 100%)',
          plasmaGradient: 'conic-gradient(from 0deg at 50% 50%, #f59e0b, #fef08a, #d97706, #fbbf24, #f59e0b)',
          statusText: 'CentroAI pensando...',
          statusDot: 'bg-accent-400 animate-spin',
          spinSpeed: 'animate-orb-spin-fast',
        };
      case 'speaking':
        return {
          glowColor: 'rgba(245, 158, 11, 0.65)', // Centronea Amber #f59e0b
          glowOuter: 'rgba(217, 119, 6, 0.45)', // Centronea Deep Orange #d97706
          coreGradient: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 45%, #d97706 100%)',
          plasmaGradient: 'conic-gradient(from 90deg at 50% 50%, #fbbf24, #f59e0b, #ea580c, #d97706, #fbbf24)',
          statusText: 'Interrumpir',
          statusDot: 'bg-amber-400 animate-pulse',
          spinSpeed: 'animate-orb-spin',
        };
      case 'muted':
      default:
        return {
          glowColor: 'rgba(148, 163, 184, 0.25)',
          glowOuter: 'rgba(71, 85, 105, 0.2)',
          coreGradient: 'linear-gradient(135deg, #475569 0%, #334155 50%, #1e293b 100%)',
          plasmaGradient: 'conic-gradient(from 0deg at 50% 50%, #475569, #64748b, #334155, #475569)',
          statusText: 'En espera',
          statusDot: 'bg-slate-400',
          spinSpeed: 'animate-orb-spin',
        };
    }
  }, [state]);

  // Escala reactiva basada en volumen del audio
  const reactiveScale = 1 + Math.min(volume * 0.28, 0.32);

  return (
    <div className="relative flex flex-col items-center justify-center select-none py-8">
      {/* Contenedor central del Orbe - 100% Acelerado por GPU */}
      <motion.button
        type="button"
        aria-label={state === 'speaking' ? 'Interrumpir respuesta' : state === 'listening' ? 'Enviar consulta de voz' : state === 'muted' ? 'Reactivar micrófono' : 'Iniciar consulta de voz'}
        className="relative flex items-center justify-center cursor-pointer group rounded-full border-0 bg-transparent p-0 touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-400"
        style={{ width: size, height: size, willChange: 'transform' }}
        animate={{ scale: reactiveScale }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        onClick={onClick}
        whileHover={{ scale: reactiveScale * 1.03 }}
        whileTap={{ scale: reactiveScale * 0.97 }}
      >
        {/* Anillos de ondas expansivas reactivas (Compositor puro: transform + opacity) */}
        {(state === 'speaking' || state === 'listening') && (
          <>
            <div
              className="absolute inset-0 rounded-full animate-orb-ring pointer-events-none transition-opacity duration-300"
              style={{
                border: `2px solid ${config.glowColor}`,
                opacity: state === 'speaking' ? 0.75 : Math.max(0.2, Math.min(0.8, volume * 2.5)),
              }}
            />
            <div
              className="absolute inset-0 rounded-full animate-orb-ring pointer-events-none transition-opacity duration-300"
              style={{
                border: `1.5px solid ${config.glowOuter}`,
                opacity: state === 'speaking' ? 0.6 : Math.max(0.15, Math.min(0.6, volume * 2)),
                animationDelay: '1.2s',
              }}
            />
          </>
        )}

        {/* Halo exterior de resplandor difuso (Glow Aura mediante radial-gradient ultra-ligero sin blur pesado) */}
        <div
          className="absolute -inset-8 rounded-full pointer-events-none transition-opacity duration-500"
          style={{
            background: `radial-gradient(circle, ${config.glowColor} 0%, ${config.glowOuter} 45%, transparent 70%)`,
            opacity: state === 'speaking' || state === 'thinking' ? 0.9 : 0.6,
          }}
        />

        {/* Capa 1: Núcleo esférico fluido con gradiente y sombra sutil */}
        <div
          className="absolute inset-0 rounded-full shadow-xl transition-colors duration-500"
          style={{
            background: config.coreGradient,
            boxShadow: `0 0 35px ${config.glowColor}`,
          }}
        />

        {/* Capa 2: Vórtice de plasma en rotación continua (100% GPU transform: rotate) */}
        <div
          className={`absolute inset-1.5 rounded-full opacity-75 ${config.spinSpeed}`}
          style={{
            background: config.plasmaGradient,
            willChange: 'transform',
          }}
        />

        {/* Capa 3: Brillo especular dinámico suave */}
        <div
          className="absolute inset-2 rounded-full pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.65) 0%, rgba(255, 255, 255, 0.1) 40%, transparent 65%)',
          }}
        />

        {/* Capa 4: Hotspot central brillante */}
        <div
          className={`absolute w-16 h-16 rounded-full pointer-events-none transition-transform duration-300 ${
            state === 'thinking' ? 'animate-pulse' : ''
          }`}
          style={{
            background: 'radial-gradient(circle, rgba(255, 255, 255, 0.9) 0%, rgba(255, 255, 255, 0.25) 45%, transparent 70%)',
          }}
        />

        {/* Indicador táctil en el centro del orbe */}
        <div className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 pointer-events-none ${
          state === 'speaking' ? 'opacity-95' : 'opacity-0 group-hover:opacity-100'
        }`}>
          <span className="text-[11px] font-bold tracking-wider text-white uppercase px-3.5 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/25 shadow-xl">
            {state === 'speaking' ? 'Interrumpir' : state === 'listening' ? 'Tocá para enviar' : 'Tocá para consultar'}
          </span>
        </div>
      </motion.button>

      {/* Etiqueta de Estado Dinámica */}
      <div className="mt-8 flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-slate-900/60 border border-white/10 backdrop-blur-xl shadow-lg">
        <span className={`w-2.5 h-2.5 rounded-full ${config.statusDot}`} />
        <span className="text-xs font-medium tracking-wide text-slate-200">
          {config.statusText}
        </span>
      </div>
    </div>
  );
}

export default React.memo(NeuralVoiceOrb);
