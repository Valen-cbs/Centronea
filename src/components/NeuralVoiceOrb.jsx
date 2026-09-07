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
          morphSpeed: 'animate-orb-morph',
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
          morphSpeed: 'animate-orb-morph-fast',
          spinSpeed: 'animate-orb-spin-fast',
        };
      case 'speaking':
        return {
          glowColor: 'rgba(245, 158, 11, 0.65)', // Centronea Amber #f59e0b
          glowOuter: 'rgba(217, 119, 6, 0.45)', // Centronea Deep Orange #d97706
          coreGradient: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 45%, #d97706 100%)',
          plasmaGradient: 'conic-gradient(from 90deg at 50% 50%, #fbbf24, #f59e0b, #ea580c, #d97706, #fbbf24)',
          statusText: 'CentroAI hablando...',
          statusDot: 'bg-accent-400 animate-pulse',
          morphSpeed: 'animate-orb-morph-fast',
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
          morphSpeed: 'animate-orb-morph',
          spinSpeed: 'animate-orb-spin',
        };
    }
  }, [state]);

  // Escala reactiva basada en volumen del audio
  const reactiveScale = 1 + Math.min(volume * 0.28, 0.32);

  return (
    <div className="relative flex flex-col items-center justify-center select-none py-8">
      {/* Contenedor central del Orbe */}
      <motion.div
        className="relative flex items-center justify-center cursor-pointer group"
        style={{ width: size, height: size }}
        animate={{ scale: reactiveScale }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        onClick={onClick}
        whileHover={{ scale: reactiveScale * 1.03 }}
        whileTap={{ scale: reactiveScale * 0.97 }}
      >
        {/* Anillos de ondas expansivas reactivas continuas (sin parpadeos) */}
        {(state === 'speaking' || state === 'listening') && (
          <>
            <div
              className="absolute inset-0 rounded-full animate-orb-ring pointer-events-none transition-opacity duration-300"
              style={{
                border: `2px solid ${config.glowColor}`,
                opacity: state === 'speaking' ? 0.75 : Math.max(0.25, Math.min(0.8, volume * 2.5)),
                filter: 'blur(1px)',
              }}
            />
            <div
              className="absolute inset-0 rounded-full animate-orb-ring pointer-events-none transition-opacity duration-300"
              style={{
                border: `1.5px solid ${config.glowOuter}`,
                opacity: state === 'speaking' ? 0.6 : Math.max(0.15, Math.min(0.6, volume * 2)),
                animationDelay: '1.2s',
                filter: 'blur(2px)',
              }}
            />
          </>
        )}

        {/* Halo exterior de resplandor difuso (Glow Aura) */}
        <div
          className="absolute -inset-10 rounded-full transition-all duration-700 pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${config.glowColor} 0%, ${config.glowOuter} 55%, transparent 75%)`,
            filter: 'blur(35px)',
            opacity: state === 'speaking' || state === 'thinking' ? 0.95 : 0.65,
          }}
        />

        {/* Segundo Halo interno para profundidad */}
        <div
          className="absolute -inset-4 rounded-full transition-all duration-500 pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${config.glowColor} 20%, transparent 70%)`,
            filter: 'blur(18px)',
            opacity: 0.8,
          }}
        />

        {/* Capa 1: Superficie fluida morphing (Outer Plasma Membrane) */}
        <div
          className={`absolute inset-0 transition-all duration-700 shadow-2xl ${config.morphSpeed}`}
          style={{
            background: config.coreGradient,
            boxShadow: `0 0 60px ${config.glowColor}, inset 0 0 40px rgba(255, 255, 255, 0.4)`,
            filter: 'contrast(125%) saturate(140%)',
          }}
        />

        {/* Capa 2: Vórtice interno de plasma en contra-rotación */}
        <div
          className={`absolute inset-2 rounded-full opacity-85 mix-blend-overlay ${config.spinSpeed}`}
          style={{
            background: config.plasmaGradient,
            filter: 'blur(8px)',
          }}
        />

        {/* Capa 3: Remolino de micro-gotas y gradiente líquido (Dynamic Shimmer) */}
        <div
          className="absolute inset-4 rounded-full opacity-70 animate-orb-spin-reverse mix-blend-color-dodge pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 35% 35%, rgba(255, 255, 255, 0.85) 0%, rgba(255,255,255,0) 60%)',
            filter: 'blur(4px)',
          }}
        />

        {/* Capa 4: Núcleo incandescente central (Hotspot) */}
        <motion.div
          className="absolute w-20 h-20 rounded-full pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0.3) 50%, transparent 75%)',
            filter: 'blur(6px)',
          }}
          animate={{
            scale: state === 'thinking' ? [0.8, 1.25, 0.8] : [0.95, 1.08, 0.95],
            opacity: state === 'thinking' ? [0.6, 1, 0.6] : [0.75, 0.95, 0.75],
          }}
          transition={{
            duration: state === 'thinking' ? 1.5 : 3,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />

        {/* Indicador táctil sutil en hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <span className="text-[11px] font-semibold tracking-wider text-white/90 uppercase px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/20 shadow-lg">
            {state === 'speaking' ? 'Interrumpir' : state === 'listening' ? 'Tocá para enviar' : 'Tocá para consultar'}
          </span>
        </div>
      </motion.div>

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
