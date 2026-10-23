import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getThinkingText } from '../lib/robotIntents.js';
import RobotSvgDefs, { getRobotDefIds } from './robot/RobotSvgDefs.jsx';

const SITTING_DEF_IDS = getRobotDefIds('sitting_robot');

const CLICK_PHRASES = [
  '¡Tomamos tu usado en parte de pago! 🔄',
  '¡Financiación con cuotas accesibles! 💳',
  '¡Todos nuestros autos tienen garantía! 🛡️',
  '¡Aceptamos USD billete o pesos al día! 💵',
  '¿Buscás un 0km o usado seleccionado? 🚗',
  '¡Visitanos en Av. Alvear 599, Resistencia! 📍',
  '¡Estoy acá para lo que necesites! 🤖✨',
  '¿Querés coordinar directo con Miguel Cabás? 📲',
];

const PARTICLE_GLYPHS = ['✨', '⚡', '💙', '⭐', '🚗'];

/**
 * CentroAISittingRobot - Mascota interactiva premium de Centronea
 *
 * Optimizado para máxima fluidez a 120 FPS con mínimo consumo de CPU/batería:
 * - Bucles continuos delegados al compositor de la GPU mediante CSS keyframes en index.css.
 * - Cero inserción dinámica de <style> en el DOM para erradicar style recalculations.
 * - Eliminación de filtros SVG pesados rasterizados que traban el renderizado al abrir/cerrar.
 * - Pausa total en pestañas ocultas mediante Page Visibility API.
 * - Expresiones reactivas dinámicas:
 *     * Atento / Curioso al teclear (mira hacia abajo al chat)
 *     * Reflexivo / Escaneo inteligente al pensar (manito al mentón y barrido)
 *     * Festejo con guiño cómplice al responder
 *     * Modo reposo (Zzz) tras 45s de inactividad con despertar simpático
 *     * Micro-partículas y frases útiles de la concesionaria al hacer clic
 */
export default function CentroAISittingRobot({
  isThinking = false,
  isListening = false,
  isSpeaking = false,
  isOpen = false,
  lastQuery = '',
  isTyping = false,
  activeCar = null,
  className = '',
}) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [isWinking, setIsWinking] = useState(false);
  const [isWaving, setIsWaving] = useState(true);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const [isSleeping, setIsSleeping] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [speechBubble, setSpeechBubble] = useState(() => (
    (isOpen && !isThinking && !isListening)
      ? (activeCar?.marca ? `¡Hola! 👋 ¿Te ayudo con este ${activeCar.marca}?` : '¡Hola! 👋 ¿En qué te ayudo hoy?')
      : ''
  ));
  const [clickCount, setClickCount] = useState(0);
  const [particles, setParticles] = useState([]);
  const [isPageHidden, setIsPageHidden] = useState(false);

  const waveTimerRef = useRef(null);
  const bubbleTimerRef = useRef(null);
  const winkTimerRef = useRef(null);
  const blinkTimerRef = useRef(null);
  const lastInteractionRef = useRef(Date.now());
  const prevThinkingRef = useRef(isThinking);
  const prevIsOpenRef = useRef(false);

  // Despertar o renovar interacción (estable con deps vacías)
  const registerActivity = useCallback(() => {
    lastInteractionRef.current = Date.now();
    setIsSleeping((prev) => {
      if (prev) {
        setIsWinking(true);
        setTimeout(() => setIsWinking(false), 900);
        return false;
      }
      return prev;
    });
  }, []);

  // Saludo contextual al abrirse el chat (sin re-renders en cascada)
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      clearTimeout(waveTimerRef.current);
      clearTimeout(bubbleTimerRef.current);

      setIsSleeping(false);
      setIsWaving(true);
      registerActivity();

      if (!isThinking && !isListening) {
        const welcomeText = activeCar?.marca
          ? `¡Hola! 👋 ¿Te ayudo con este ${activeCar.marca}?`
          : '¡Hola! 👋 ¿En qué te ayudo hoy?';

        setSpeechBubble(welcomeText);

        waveTimerRef.current = setTimeout(() => setIsWaving(false), 3200);
        bubbleTimerRef.current = setTimeout(() => setSpeechBubble(''), 4500);
      }
    }
    prevIsOpenRef.current = isOpen;
    if (isOpen && (isThinking || isListening)) {
      setSpeechBubble('');
      setIsWaving(false);
      setIsSleeping(false);
      setIsWinking(false);
      registerActivity();
    }

    return () => {
      clearTimeout(waveTimerRef.current);
      clearTimeout(bubbleTimerRef.current);
    };
  }, [isOpen, activeCar, isThinking, isListening, registerActivity]);

  // Festejo cuando la IA termina de responder
  useEffect(() => {
    const wasThinking = prevThinkingRef.current;
    prevThinkingRef.current = isThinking;
    if (wasThinking && !isThinking && isOpen) {
      setIsCelebrating(true);
      registerActivity();
      const t = setTimeout(() => setIsCelebrating(false), 1800);
      return () => clearTimeout(t);
    }
  }, [isThinking, isOpen, registerActivity]);

  // Detección de escritura: despierta al robot y le enfoca la mirada
  useEffect(() => {
    if (isTyping) {
      registerActivity();
    }
  }, [isTyping, registerActivity]);

  // Pausa en segundo plano cuando la pestaña del navegador no está visible
  useEffect(() => {
    const handleVisibility = () => {
      setIsPageHidden(document.hidden);
      if (!document.hidden) {
        registerActivity();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [registerActivity]);

  // Parpadeo y guiños orgánicos (solo si la página está activa y el robot no duerme)
  useEffect(() => {
    if (isPageHidden || isSleeping) return;

    let timeoutId;
    const scheduleNextBlink = () => {
      const delay = 3500 + Math.random() * 3000;
      timeoutId = setTimeout(() => {
        if (isPageHidden || isSleeping) return;

        // 20% de probabilidad de guiño picarón, 80% parpadeo doble
        if (Math.random() < 0.22 && !isThinking) {
          setIsWinking(true);
          winkTimerRef.current = setTimeout(() => {
            setIsWinking(false);
            scheduleNextBlink();
          }, 450);
        } else {
          setIsBlinking(true);
          blinkTimerRef.current = setTimeout(() => {
            setIsBlinking(false);
            scheduleNextBlink();
          }, 160);
        }
      }, delay);
    };

    scheduleNextBlink();

    return () => {
      clearTimeout(timeoutId);
      clearTimeout(winkTimerRef.current);
      clearTimeout(blinkTimerRef.current);
    };
  }, [isPageHidden, isSleeping, isThinking]);

  // Temporizador de reposo / Standby (Zzz) tras 45s de inactividad
  useEffect(() => {
    if (!isOpen || isThinking || isListening || isTyping) return;

    const interval = setInterval(() => {
      if (Date.now() - lastInteractionRef.current > 45000 && !isSleeping && !isHovered) {
        setIsSleeping(true);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [isOpen, isThinking, isListening, isTyping, isSleeping, isHovered]);

  // Interacción táctil o clic: Saludo, salto alegre, frases de Centronea y partículas
  const handleRobotClick = (e) => {
    e.stopPropagation();
    registerActivity();
    clearTimeout(waveTimerRef.current);
    clearTimeout(bubbleTimerRef.current);

    setIsWaving(true);
    setIsCelebrating(true);
    setTimeout(() => setIsCelebrating(false), 900);

    // Generar ráfaga de 3 partículas flotantes
    const newParticles = [
      { id: Date.now() + 1, glyph: PARTICLE_GLYPHS[clickCount % PARTICLE_GLYPHS.length], x: -16, y: -40 },
      { id: Date.now() + 2, glyph: '✨', x: 12, y: -50 },
      { id: Date.now() + 3, glyph: '⚡', x: 26, y: -35 },
    ];
    setParticles(newParticles);
    setTimeout(() => setParticles([]), 1100);

    setSpeechBubble(CLICK_PHRASES[clickCount % CLICK_PHRASES.length]);
    setClickCount((prev) => prev + 1);

    waveTimerRef.current = setTimeout(() => setIsWaving(false), 2600);
    bubbleTimerRef.current = setTimeout(() => setSpeechBubble(''), 4200);
  };

  const isExcited = !isThinking && (isWaving || isCelebrating || isHovered);
  const isLookingDown = isTyping && !isExcited && !isThinking;

  return (
    <div
      className={`relative select-none cursor-pointer group w-[105px] h-[112px] sm:w-[120px] sm:h-[128px] ${className}`}
      onClick={handleRobotClick}
      onMouseEnter={() => {
        setIsHovered(true);
        registerActivity();
      }}
      onMouseLeave={() => setIsHovered(false)}
      title="CentroAI - Tu asesor virtual (hacé click para interactuar)"
    >

      {/* Partículas flotantes emitidas al hacer clic */}
      <AnimatePresence>
        {particles.map((p) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 1, x: 0, y: 0, scale: 0.6 }}
            animate={{ opacity: 0, x: p.x, y: p.y, scale: 1.25 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.95, ease: 'easeOut' }}
            className="absolute top-2 left-1/2 text-accent-400 text-base pointer-events-none z-50 drop-shadow-md"
          >
            {p.glyph}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Letra 'Z' flotante en modo reposo */}
      {isSleeping && (
        <div className="absolute top-0 right-3 text-cyan-300 font-extrabold text-xs pointer-events-none cai-zzz-char select-none z-30">
          z Z
        </div>
      )}

      {/* Globo de diálogo flotante interactivo */}
      <AnimatePresence mode="wait">
        {(speechBubble || isListening || isThinking) && (
          <motion.div
            key="robot-status"
            initial={{ opacity: 0, y: 4, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.92 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`absolute -top-8 sm:-top-9 left-0 sm:left-1/2 sm:-translate-x-1/2 w-max max-w-[calc(100vw-4rem)] sm:max-w-none sm:whitespace-nowrap px-3.5 py-1.5 rounded-full bg-slate-900/95 text-white text-[11px] sm:text-xs font-semibold shadow-2xl border z-40 flex items-center gap-1.5 pointer-events-none select-none backdrop-blur-xs ${
              isListening ? 'border-rose-400/80 ring-2 ring-rose-500/20' : 'border-accent-400/50'
            }`}
          >
            {isListening ? (
              <>
                <span className="text-rose-300 font-bold text-[11px]">¡Te escucho! 🎙️</span>
                <span className="flex items-end gap-0.5 ml-0.5 h-3">
                  <span className="w-1 h-2 rounded-full bg-rose-400 animate-pulse" />
                  <span className="w-1 h-3 rounded-full bg-rose-500 animate-pulse [animation-delay:150ms]" />
                  <span className="w-1 h-1.5 rounded-full bg-rose-400 animate-pulse [animation-delay:300ms]" />
                </span>
              </>
            ) : isThinking ? (
              <>
                <span className="text-accent-300 font-bold text-[11px]">{getThinkingText(lastQuery)}</span>
                <span className="flex gap-1 ml-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                </span>
              </>
            ) : (
              <span>{speechBubble}</span>
            )}
            {/* Puntero del globo apuntando hacia la antena */}
            <div
              className={`absolute -bottom-1 left-10 sm:left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-slate-900 rotate-45 border-r border-b ${
                isListening ? 'border-rose-400/80' : 'border-accent-400/50'
              }`}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Halo de luz / Aura tecnológica de fondo */}
      <div
        className={`absolute -inset-2 rounded-full blur-xl -z-10 transition-all duration-500 pointer-events-none ${
          isSpeaking
            ? 'bg-gradient-to-t from-accent-400/50 via-orange-400/40 to-emerald-500/30 scale-125 animate-pulse'
            : isThinking
            ? 'bg-gradient-to-t from-amber-400/50 via-accent-500/40 to-orange-600/30 scale-120 animate-pulse'
            : isExcited
            ? 'bg-gradient-to-t from-accent-400/40 via-amber-400/25 to-transparent scale-110'
            : isSleeping
            ? 'bg-gradient-to-t from-slate-600/20 to-transparent scale-90'
            : 'bg-gradient-to-t from-accent-400/20 to-transparent scale-100'
        }`}
      />

      {/* Contenedor principal con respiración sutil fluida */}
      <div
        className={`w-full h-full transition-transform duration-300 ${
          isPageHidden ? 'cai-paused' : isSleeping ? '' : 'cai-animated-float'
        } ${isExcited ? 'scale-[1.04]' : 'scale-100'}`}
      >
        <svg
          viewBox="0 0 130 130"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-xl"
        >
          <RobotSvgDefs customIds={SITTING_DEF_IDS} />

          {/* ================= PIERNAS COLGANDO SOBRE EL BORDE (y = 88 es el borde) ================= */}
          {/* Muslo izquierdo */}
          <rect x="40" y="83" width="16" height="8" rx="4" fill="#475569" />

          {/* Pierna izquierda colgante animada por GPU */}
          <g className={isPageHidden || isSleeping ? '' : 'cai-animated-leg-l'}>
            <rect x="42" y="87" width="12" height="19" rx="5" fill="#334155" />
            <rect x="37" y="102" width="18" height="9" rx="4.5" fill="#0F172A" />
            <ellipse cx="46" cy="111" rx="6" ry="1.8" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
          </g>

          {/* Muslo derecho */}
          <rect x="68" y="83" width="16" height="8" rx="4" fill="#475569" />

          {/* Pierna derecha colgante animada por GPU */}
          <g className={isPageHidden || isSleeping ? '' : 'cai-animated-leg-r'}>
            <rect x="70" y="87" width="12" height="19" rx="5" fill="#334155" />
            <rect x="69" y="102" width="18" height="9" rx="4.5" fill="#0F172A" />
            <ellipse cx="78" cy="111" rx="6" ry="1.8" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
          </g>

          {/* ================= TORSO SENTADO ================= */}
          <rect
            x="36"
            y="52"
            width="52"
            height="36"
            rx="16"
            fill={`url(#${SITTING_DEF_IDS.torsoGrad})`}
            stroke="#94A3B8"
            strokeWidth="1.8"
          />

          {/* Placa pectoral aerodinámica */}
          <rect x="43" y="56" width="38" height="24" rx="10" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1" />

          {/* Reactor Central de Energía (pulsa como un corazón inteligente) */}
          <circle
            cx="62"
            cy="68"
            r="6"
            fill={`url(#${SITTING_DEF_IDS.cyanGrad})`}
            className={isPageHidden ? '' : 'cai-animated-core'}
          />
          <circle cx="62" cy="68" r="3" fill="#FFFFFF" />

          {/* ================= BRAZO IZQUIERDO (Apoyado firmemente en el marco) ================= */}
          <circle cx="34" cy="58" r="5" fill="#64748B" />
          <rect x="25" y="57" width="10" height="25" rx="5" fill="#94A3B8" transform="rotate(18 25 57)" />
          <ellipse cx="28" cy="85" rx="6.5" ry="4.5" fill="#334155" />
          <circle cx="28" cy="85" r="2" fill="#38BDF8" opacity="0.8" />



          {/* ================= CUELLO ================= */}
          <rect x="54" y="47" width="16" height="7" rx="3.5" fill="#475569" />

          {/* ================= CABEZA Y VISOR OLED ================= */}
          <g
            style={{
              transformOrigin: '62px 50px',
              transform: isLookingDown
                ? 'rotate(3.5deg) translateY(1.5px)'
                : isThinking
                ? 'rotate(-3deg) translateY(-1px)'
                : isCelebrating
                ? 'rotate(2deg) translateY(-2px)'
                : 'none',
              transition: 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            {/* Antena superior */}
            <line x1="62" y1="14" x2="62" y2="4" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
            <circle cx="62" cy="3" r="5" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
            <circle cx="62" cy="3" r="2" fill="#FFFFFF" />

            {/* Ondas holográficas de la antena al pensar */}
            {isThinking && (
              <>
                <circle cx="62" cy="3" r="10" stroke="#38BDF8" strokeWidth="1.8" opacity="0.6" className="animate-ping" />
                <circle cx="62" cy="3" r="15" stroke="#0284C7" strokeWidth="1" opacity="0.3" className="animate-pulse" />
              </>
            )}

            {/* Sensores laterales / Orejitas */}
            <rect x="25" y="24" width="7" height="15" rx="3.5" fill="#64748B" />
            <circle
              cx="28.5"
              cy="31.5"
              r="2"
              fill={isListening ? '#F43F5E' : '#38BDF8'}
              className={isListening ? 'animate-pulse' : ''}
            />

            <rect x="92" y="24" width="7" height="15" rx="3.5" fill="#64748B" />
            <circle
              cx="95.5"
              cy="31.5"
              r="2"
              fill={isListening ? '#F43F5E' : '#38BDF8'}
              className={isListening ? 'animate-pulse' : ''}
            />

            {/* Casco redondeado futurista titanio */}
            <rect
              x="30"
              y="11"
              width="64"
              height="42"
              rx="18"
              fill={`url(#${SITTING_DEF_IDS.bodyGrad})`}
              stroke="#94A3B8"
              strokeWidth="1.8"
            />
            {/* Brillo curvo superior de cerámica pulida */}
            <path d="M40 15C48 13 76 13 84 15" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />

            {/* Pantalla Visor Digital OLED */}
            <rect
              x="36"
              y="19"
              width="52"
              height="28"
              rx="12"
              fill={`url(#${SITTING_DEF_IDS.visorGrad})`}
              stroke="#1E293B"
              strokeWidth="1.5"
            />
            {/* Reflejo de cristal curvado */}
            <path d="M40 21L52 21L44 44L40 44C38 44 37 42 38 41L40 21Z" fill="#FFFFFF" opacity="0.08" />

            {/* ================= OJOS DIGITALES LED EXPRESIVOS ================= */}
            {isSleeping ? (
              /* Modo Reposo / Dormitando: Ojos cerrados relajados (- -) */
              <g>
                <path d="M43 33 Q48 36 53 33" stroke="#38BDF8" strokeWidth="2.8" strokeLinecap="round" fill="none" opacity="0.8" />
                <path d="M71 33 Q76 36 81 33" stroke="#38BDF8" strokeWidth="2.8" strokeLinecap="round" fill="none" opacity="0.8" />
              </g>
            ) : isWinking ? (
              /* Modo Guiño cómplice (> •) */
              <g>
                {/* Ojo izquierdo normal brillante */}
                <circle cx="48" cy="33" r="5.5" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
                <circle cx="50" cy="31" r="2" fill="#FFFFFF" opacity="0.95" />
                {/* Ojo derecho en guiño alegre */}
                <path d="M72 34C72 27 80 27 80 34" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M57 41C60 42.5 64 42.5 67 41" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
              </g>
            ) : isExcited ? (
              /* Ojos felices en arco alegre (^ ^) */
              <g>
                <path d="M44 33C44 26 52 26 52 33" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M72 33C72 26 80 26 80 33" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
                {/* Sonrisita LED simpática */}
                <path d="M57 40C59 42 65 42 67 40" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            ) : isBlinking ? (
              /* Parpadeo biónico ultrarrápido */
              <g>
                <line x1="44" y1="33" x2="52" y2="33" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
                <line x1="72" y1="33" x2="80" y2="33" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
              </g>
            ) : isThinking ? (
              /* Modo Análisis / Escaneo Inteligente */
              <g>
                <g className={isPageHidden ? '' : 'cai-animated-scanner'}>
                  <rect x="40" y="30" width="16" height="5" rx="2.5" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
                  <circle cx="48" cy="32.5" r="1.5" fill="#FFFFFF" />
                </g>
                <circle cx="42" cy="32.5" r="1" fill="#38BDF8" opacity="0.4" />
                <circle cx="82" cy="32.5" r="1" fill="#38BDF8" opacity="0.4" />
              </g>
            ) : isLookingDown ? (
              /* Modo Atento al teclado: Ojos mirando hacia abajo */
              <g>
                <circle cx="48" cy="35" r="5.2" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
                <circle cx="48" cy="36.5" r="1.8" fill="#FFFFFF" opacity="0.95" />

                <circle cx="76" cy="35" r="5.2" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
                <circle cx="76" cy="36.5" r="1.8" fill="#FFFFFF" opacity="0.95" />

                <path d="M58 41C60 42 64 42 66 41" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
              </g>
            ) : (
              /* Ojos normales grandes estilo EVE / Astro Bot */
              <g>
                <circle cx="48" cy="33" r="5.5" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
                <circle cx="50" cy="31" r="2" fill="#FFFFFF" opacity="0.95" />

                <circle cx="76" cy="33" r="5.5" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
                <circle cx="78" cy="31" r="2" fill="#FFFFFF" opacity="0.95" />

                <path d="M57 41C60 42.5 64 42.5 67 41" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
              </g>
            )}
          </g>

          {/* ================= BRAZO DERECHO (Armónico, consistente y en primer plano) ================= */}
          {/* Hombro articular derecho */}
          <circle cx="90" cy="58" r="5" fill="#64748B" />

          {/* AnimatePresence para transiciones suaves de postura sin saltos */}
          <AnimatePresence mode="wait">
            {isThinking ? (
              /* Modo Pensando: Mano al mentón en pose reflexiva */
              <motion.g
                key="arm-thinking"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
              >
                <line x1="90" y1="58" x2="82" y2="50" stroke="#94A3B8" strokeWidth="8" strokeLinecap="round" />
                <circle cx="82" cy="50" r="4.2" fill="#64748B" />
                <line x1="82" y1="50" x2="72" y2="45" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
                <circle cx="72" cy="45" r="4.8" fill="#334155" />
                <circle cx="72" cy="45" r="1.8" fill="#38BDF8" />
              </motion.g>
            ) : isExcited ? (
              /* Modo Saludo: Mismas proporciones, escala y color exacto que el brazo izquierdo */
              <motion.g
                key="arm-waving"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              >
                {/* Brazo superior: mismo color #94A3B8 y grosor 8.5px */}
                <line
                  x1="90"
                  y1="58"
                  x2="102"
                  y2="48"
                  stroke="#94A3B8"
                  strokeWidth="8.5"
                  strokeLinecap="round"
                />

                {/* Codo articular nítido en (102, 48) fuera del cuerpo */}
                <circle cx="102" cy="48" r="4.5" fill="#64748B" />

                {/* Antebrazo y mano con pivote exacto en el codo (0, 0 en espacio trasladado) */}
                <g transform="translate(102, 48)">
                  <g className={isPageHidden ? '' : 'cai-animated-forearm'}>
                    {/* Antebrazo con el mismo grosor y tono exacto #94A3B8 */}
                    <rect x="-4" y="-15" width="8" height="15" rx="4" fill="#94A3B8" />

                    {/* Mano articulada con tamaño armónico idéntico al otro brazo */}
                    <g className={isPageHidden ? '' : 'cai-animated-palm'}>
                      <circle cx="0" cy="-16" r="5.5" fill="#334155" />
                      <circle cx="0" cy="-16" r="2.8" fill={`url(#${SITTING_DEF_IDS.cyanGrad})`} />
                      <circle cx="0" cy="-16" r="1.2" fill="#FFFFFF" />

                      {/* Deditos robóticos proporcionales */}
                      <rect x="-4.2" y="-21" width="2" height="5" rx="1" fill="#475569" transform="rotate(-12 -4.2 -21)" />
                      <rect x="-1" y="-22" width="2" height="6" rx="1" fill="#475569" />
                      <rect x="2.2" y="-21" width="2" height="5" rx="1" fill="#475569" transform="rotate(12 2.2 -21)" />
                    </g>
                  </g>
                </g>
              </motion.g>
            ) : (
              /* Modo Descanso / Idle: Mismo brazo descansando sobre el marco */
              <motion.g
                key="arm-resting"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              >
                <rect x="89" y="57" width="10" height="25" rx="5" fill="#94A3B8" transform="rotate(-18 89 57)" />
                <ellipse cx="96" cy="85" rx="6.5" ry="4.5" fill="#334155" />
                <circle cx="96" cy="85" r="2" fill="#38BDF8" opacity="0.8" />
              </motion.g>
            )}
          </AnimatePresence>
        </svg>
      </div>
    </div>
  );
}
