import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import RobotSvgDefs from './robot/RobotSvgDefs.jsx';
import RobotEyes from './robot/RobotEyes.jsx';
import RobotHead from './robot/RobotHead.jsx';

const CATALOG_PHRASES = [
  '¡Hola! 👋 ¿Buscás tu próximo auto?',
  '¡Psst! 🚗 ¿Querés conocer las cuotas?',
  '¡Mirá qué naves! ✨ ¿Tenés alguna duda?',
  '¡Hola! 🤖 ¿Tenés un usado para permutar?',
  '¡Hola! 👋 Todos con garantía de 3 meses',
  '¡Acá estoy! 🚗 ¿Te ayudo a elegir?',
];

const DETAIL_PHRASES = [
  '¡Hola! 👋 ¿Te interesa este vehículo?',
  '¡Psst! 🚗 ¿Querés calcular las cuotas?',
  '¡Hola! 🤖 ¿Tenés un auto para permutar?',
  '¡Acá estoy! 👋 Consultame lo que necesites',
];

const MESSAGE_INTERVAL = 10000;
const SEQUENCE = [
  ['emerge', 700],
  ['look_left', 1000],
  ['look_right', 1000],
  ['greet', 3100],
  ['hide', 320],
];
const APPROACH_DURATION = 2700;
const ACTIVE_DURATION = 6120;

const PEEK_DEF_IDS = {
  bodyGrad: 'peekBodyGrad',
  torsoGrad: 'peekTorsoGrad',
  visorGrad: 'peekVisorGrad',
  cyanGrad: 'peekCyanGrad',
  glowFilter: 'peekGlowFilter',
  softShadow: 'peekSoftShadow',
};

export default function CentroAIPeekingRobot({ isOpen = false, onOpenChat }) {
  const location = useLocation();
  const [phase, setPhase] = useState('hidden');
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [hasOpenedBefore, setHasOpenedBefore] = useState(() => {
    try { return sessionStorage.getItem('centroai_peek_has_interacted') === 'true'; } catch { return false; }
  });
  const isCarDetail = location.pathname.startsWith('/auto/');
  const isCatalog = location.pathname === '/' || isCarDetail;
  const phrases = useMemo(() => isCarDetail ? DETAIL_PHRASES : CATALOG_PHRASES, [isCarDetail]);
  const currentPhrase = phrases[phraseIndex % phrases.length];

  const handleOpenChat = () => {
    setHasOpenedBefore(true);
    try { sessionStorage.setItem('centroai_peek_has_interacted', 'true'); } catch {}
    onOpenChat?.();
  };

  // Un único temporizador: primer mensaje a los 10s y siguientes cada 10s.
  // Al volver a una pestaña visible se inicia una espera completa, sin acumular saludos.
  useEffect(() => {
    let timer;
    let cancelled = false;
    const schedule = (callback, delay) => { timer = setTimeout(callback, delay); };
    const step = (index) => {
      if (cancelled || document.hidden) return;
      if (index === SEQUENCE.length) {
        setPhase('hidden');
        schedule(() => step(0), MESSAGE_INTERVAL - ACTIVE_DURATION);
        return;
      }
      if (index === 0) setPhraseIndex((previous) => previous + 1);
      setPhase(SEQUENCE[index][0]);
      schedule(() => step(index + 1), SEQUENCE[index][1]);
    };
    const restart = () => {
      clearTimeout(timer);
      setPhase('hidden');
      if (!isOpen && !hasOpenedBefore && isCatalog && !document.hidden) {
        schedule(() => step(0), MESSAGE_INTERVAL - APPROACH_DURATION);
      }
    };
    restart();
    document.addEventListener('visibilitychange', restart);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', restart);
    };
  }, [isOpen, hasOpenedBefore, isCatalog, isCarDetail]);

  const isGreeting = phase === 'greet';
  const isHidden = phase === 'hidden';
  const isHiding = phase === 'hide';

  if (isOpen) return null;

  return (
    <div
      className={`absolute bottom-[calc(100%-14px)] left-3 sm:left-4 z-0 transition-opacity ${
        isHidden ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Globo de Diálogo de Saludo: Solo se muestra si el usuario NO abrió el chat aún en la sesión */}
      <AnimatePresence mode="wait">
        {isGreeting && !hasOpenedBefore && (
          <motion.div
            key={`peek-${currentPhrase}`}
            initial={{ opacity: 0, scale: 0.9, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 3 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => {
              e.stopPropagation();
              handleOpenChat();
            }}
            className="absolute -top-10 sm:-top-11 right-[-8px] sm:right-[-22px] whitespace-nowrap px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-full sm:rounded-2xl bg-slate-900 text-white text-[10px] sm:text-xs font-semibold shadow-xl border border-accent-400/50 z-30 flex items-center gap-1.5 cursor-pointer hover:border-accent-300 hover:scale-[1.02] transition-transform select-none"
            title="Hacé click para chatear con CentroAI"
          >
            <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-accent-400 shrink-0 animate-pulse" />
            <span className="bg-gradient-to-r from-accent-300 via-amber-200 to-white bg-clip-text text-transparent">
              {currentPhrase}
            </span>
            {/* Puntero apuntando de forma precisa a la antena del robot */}
            <div className="absolute -bottom-1 right-[46px] sm:right-[66px] w-2 sm:w-2.5 h-2 sm:h-2.5 bg-slate-900 rotate-45 border-r border-b border-accent-400/50" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Robot que se asoma, espía a los costados y saluda */}
      <motion.div
        initial={false}
        animate={{
          y: isHidden || isHiding ? 30 : 0,
          opacity: isHidden || isHiding ? 0 : 1,
          scale: isHidden || isHiding ? 0.9 : 1,
        }}
        transition={{
          y: {
            type: phase === 'emerge' ? 'spring' : 'tween',
            damping: 14,
            stiffness: 150,
            duration: isHiding ? 0.3 : undefined,
          },
          opacity: { duration: isHiding ? 0.22 : 0.35 },
          scale: { duration: isHiding ? 0.28 : 0.35 },
        }}
        style={{
          clipPath: 'inset(-120px -80px -20px -80px)',
        }}
        onClick={handleOpenChat}
        className="relative w-[76px] h-[66px] sm:w-[88px] sm:h-[76px] cursor-pointer select-none group"
        title="CentroAI - Tu asesor virtual (hacé click para chatear)"
      >
        {/* Aura de resplandor Neón */}
        <div className="absolute -inset-1 rounded-full bg-gradient-to-t from-accent-500/30 via-orange-400/20 to-transparent blur-md -z-10 pointer-events-none" />

        <svg
          viewBox="0 0 110 95"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-xl"
        >
          <RobotSvgDefs customIds={PEEK_DEF_IDS} />

          {/* ================= TORSO Y PECHO ================= */}
          {/* Cuerpo principal que asoma */}
          <rect
            x="33"
            y="58"
            width="44"
            height="32"
            rx="14"
            fill="url(#peekTorsoGrad)"
            stroke="#94A3B8"
            strokeWidth="1.6"
            filter="url(#peekSoftShadow)"
          />
          {/* Placa pectoral */}
          <rect x="39" y="62" width="32" height="20" rx="8" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1" />
          {/* Reactor Central de Energía pulsante */}
          <circle cx="55" cy="72" r="5" fill="url(#peekCyanGrad)" />
          <circle cx="55" cy="72" r="2.2" fill="#FFFFFF" />

          {/* ================= BRAZO IZQUIERDO ================= */}
          {/* Brazo izquierdo que baja y manito apoyada en el borde del chat */}
          <rect x="25" y="62" width="8" height="20" rx="4" fill="#94A3B8" transform="rotate(16 25 62)" />
          {/* Manito robótica izquierda afirmada sobre el chat */}
          <ellipse cx="21" cy="82" rx="5.5" ry="3.8" fill="#334155" />
          <circle cx="21" cy="82" r="1.8" fill="#38BDF8" opacity="0.8" />



          {/* ================= CUELLO ================= */}
          <rect x="48" y="50" width="14" height="6" rx="3" fill="#475569" />

          {/* ================= CABEZA ANIMADA (Gira a ambos lados al espiar) ================= */}
          <motion.g
            animate={{
              rotate:
                phase === 'look_left'
                  ? -13
                  : phase === 'look_right'
                  ? 13
                  : isGreeting
                  ? [0, -4, 4, -4, 0]
                  : 0,
              x: phase === 'look_left' ? -5 : phase === 'look_right' ? 5 : 0,
              y: isGreeting ? -1 : 0,
            }}
            transition={{
              type: 'spring',
              damping: 12,
              stiffness: 140,
            }}
            style={{ transformOrigin: '55px 52px' }}
          >
            <RobotHead defIds={PEEK_DEF_IDS} showPing={isGreeting} centerX={55}>
              {/* ================= OJOS Y EXPRESIÓN ================= */}
              {/* Los ojos se mueven adentro del visor hacia donde está espiando */}
              <motion.g
                animate={{
                  x: phase === 'look_left' ? -6 : phase === 'look_right' ? 6 : 0,
                }}
                transition={{
                  type: 'spring',
                  damping: 14,
                  stiffness: 160,
                }}
              >
                <RobotEyes
                  variant={isGreeting ? 'happy' : 'neutral'}
                  cxLeft={41}
                  cxRight={69}
                  cy={38}
                  radius={5}
                  lookDirection={phase === 'look_left' ? 'left' : phase === 'look_right' ? 'right' : 'center'}
                  cyanGradId={PEEK_DEF_IDS.cyanGrad}
                  glowFilterId={PEEK_DEF_IDS.glowFilter}
                />
              </motion.g>

              {/* Sonrisa LED digital */}
              {isGreeting ? (
                <path
                  d="M49 46C52 49 58 49 61 46"
                  stroke="#38BDF8"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M51 46C53 47.5 57 47.5 59 46"
                  stroke="#38BDF8"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  opacity="0.85"
                />
              )}
            </RobotHead>
          </motion.g>

          {/* ================= BRAZO DERECHO (En primer plano: codo y antebrazo 100% visibles y proporcionales) ================= */}
          {/* Hombro articular derecho */}
          <circle cx="83" cy="62" r="4.5" fill="#64748B" />

          {!isGreeting ? (
            /* Cuando NO saluda: manito derecha apoyada en el borde del chat */
            <g>
              <rect x="77" y="62" width="8" height="20" rx="4" fill="#94A3B8" transform="rotate(-16 77 62)" />
              <ellipse cx="89" cy="82" rx="5.5" ry="3.8" fill="#334155" />
              <circle cx="89" cy="82" r="1.8" fill="#38BDF8" opacity="0.8" />
            </g>
          ) : (
            /* Cuando SALUDA (isGreeting): brazo extendido hacia afuera con proporciones idénticas al izquierdo */
            <g>
              {/* Brazo superior: conecta hombro (83, 62) con codo en (96, 52) libre del casco */}
              <line x1="83" y1="62" x2="96" y2="52" stroke="#94A3B8" strokeWidth="7.5" strokeLinecap="round" />

              {/* Codo articular nítido en (96, 52) */}
              <circle cx="96" cy="52" r="4" fill="#64748B" />

              {/* Antebrazo y mano con pivote exacto en el codo (0, 0 en espacio trasladado) */}
              <g transform="translate(96, 52)">
                <motion.g
                  animate={{ rotate: [-14, 18, -10, 20, -14] }}
                  transition={{ repeat: Infinity, duration: 0.78, ease: 'easeInOut' }}
                  style={{ transformOrigin: '0px 0px' }}
                >
                  {/* Antebrazo proporcional al izquierdo */}
                  <rect x="-3.5" y="-14" width="7" height="14" rx="3.5" fill="#94A3B8" />

                  {/* Mano robótica armónica */}
                  <circle cx="0" cy="-16" r="5" fill="#334155" />
                  <circle cx="0" cy="-16" r="2.6" fill="url(#peekCyanGrad)" />
                  <circle cx="0" cy="-16" r="1.1" fill="#FFFFFF" />

                  {/* Deditos proporcionados saludando */}
                  <rect x="-3.8" y="-21" width="1.8" height="5" rx="0.9" fill="#475569" transform="rotate(-12 -3.8 -21)" />
                  <rect x="-0.9" y="-22" width="1.8" height="6" rx="0.9" fill="#475569" />
                  <rect x="2" y="-21" width="1.8" height="5" rx="0.9" fill="#475569" transform="rotate(12 2 -21)" />
                </motion.g>
              </g>
            </g>
          )}
        </svg>
      </motion.div>
    </div>
  );
}
