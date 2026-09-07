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
export default function NeuralVoiceOrb({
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
          glowColor: 'rgba(6, 182, 212, 0.45)', // Cyan
          glowOuter: 'rgba(16, 185, 129, 0.35)', // Emerald
          coreGradient: 'linear-gradient(135deg, #06b6d4 0%, #0284c7 40%, #10b981 100%)',
          plasmaGradient: 'conic-gradient(from 180deg at 50% 50%, #06b6d4, #10b981, #38bdf8, #0ea5e9, #06b6d4)',
          statusText: 'Tocá para enviar',
          statusDot: 'bg-emerald-400 animate-ping',
          morphSpeed: 'animate-orb-morph',
          spinSpeed: 'animate-orb-spin',
        };
      case 'thinking':
        return {
          glowColor: 'rgba(139, 92, 246, 0.55)', // Violet
          glowOuter: 'rgba(236, 72, 153, 0.35)', // Pink/Fuchsia
          coreGradient: 'linear-gradient(135deg, #8b5cf6 0%, #6366f1 40%, #ec4899 100%)',
          plasmaGradient: 'conic-gradient(from 0deg at 50% 50%, #8b5cf6, #ec4899, #6366f1, #c084fc, #8b5cf6)',
          statusText: 'CentroAI pensando...',
          statusDot: 'bg-purple-400 animate-spin',
          morphSpeed: 'animate-orb-morph-fast',
          spinSpeed: 'animate-orb-spin-fast',
        };
      case 'speaking':
        return {
          glowColor: 'rgba(56, 189, 248, 0.6)', // Sky Blue
          glowOuter: 'rgba(245, 158, 11, 0.4)', // Amber touch
          coreGradient: 'linear-gradient(135deg, #38bdf8 0%, #2563eb 45%, #f59e0b 95%)',
          plasmaGradient: 'conic-gradient(from 90deg at 50% 50%, #38bdf8, #0284c7, #f59e0b, #60a5fa, #38bdf8)',
          statusText: 'CentroAI hablando...',
          statusDot: 'bg-sky-400 animate-pulse',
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
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        onClick={onClick}
        whileHover={{ scale: reactiveScale * 1.04 }}
        whileTap={{ scale: reactiveScale * 0.96 }}
      >
        {/* Anillos de ondas expansivas reactivas (Acoustic Ripples) */}
        {(state === 'speaking' || (state === 'listening' && volume > 0.05)) && (
          <>
            <div
              className="absolute inset-0 rounded-full animate-orb-ring pointer-events-none"
              style={{
                border: `2px solid ${config.glowColor}`,
                filter: 'blur(1px)',
              }}
            />
            <div
              className="absolute inset-0 rounded-full animate-orb-ring pointer-events-none"
              style={{
                border: `1.5px solid ${config.glowOuter}`,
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
