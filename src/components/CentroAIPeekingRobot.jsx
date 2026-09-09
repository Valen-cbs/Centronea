import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { useLocation } from 'react-router-dom';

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

const HIDE_INTERVAL = 10000; // 10s oculto entre apariciones
const EMERGE_DURATION = 700; // 0.7s asomándose desde el chat
const LOOK_LEFT_DURATION = 1000; // 1.0s mirando a la izquierda
const LOOK_RIGHT_DURATION = 1000; // 1.0s mirando a la derecha
const GREET_DURATION = 3100; // 3.1s saludando y mensaje (+1.5s extra para lectura cómoda)
const HIDE_DURATION = 320; // 0.32s ocultándose rápido de vuelta
// Duración total activa: 700 + 1000 + 1000 + 3100 + 320 = 6120ms (~6.1s)

export default function CentroAIPeekingRobot({ 
  isOpen = false, 
  isHoveredExternal = false, 
  onOpenChat 
}) {
  const location = useLocation();
  const [phase, setPhase] = useState('hidden'); // 'hidden' | 'emerge' | 'look_left' | 'look_right' | 'greet' | 'hide'
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [isHoveredSelf, setIsHoveredSelf] = useState(false);
  const isHoveredSelfRef = useRef(false);
  const isHoveredExternalRef = useRef(false);
  const timerRef = useRef(null);
  const runSequenceRef = useRef(null);

  isHoveredExternalRef.current = isHoveredExternal;
  isHoveredSelfRef.current = isHoveredSelf;
  const isHoveredTotal = isHoveredSelf || isHoveredExternal;
  const isHoveredTotalRef = useRef(false);
  isHoveredTotalRef.current = isHoveredTotal;

  // Control de sesión: una vez que el usuario entra al chat en esta sesión, no se muestra más el globo de texto
  const [hasOpenedBefore, setHasOpenedBefore] = useState(() => {
    try {
      return sessionStorage.getItem('centroai_peek_has_interacted') === 'true';
    } catch {
      return false;
    }
  });

  // Al abrirse el chat (o hacer click), recordar que ya interactuó en esta visita
  useEffect(() => {
    if (isOpen) {
      try {
        sessionStorage.setItem('centroai_peek_has_interacted', 'true');
      } catch {}
      setHasOpenedBefore(true);
    }
  }, [isOpen]);

  const handleOpenChat = () => {
    try {
      sessionStorage.setItem('centroai_peek_has_interacted', 'true');
    } catch {}
    setHasOpenedBefore(true);
    onOpenChat?.();
  };

  // Determinar si estamos en el catálogo o viendo autos
  const isCarDetail = location.pathname.startsWith('/auto');
  const isCatalog = location.pathname === '/' || isCarDetail;

  const phrases = useMemo(() => {
    return isCarDetail ? DETAIL_PHRASES : CATALOG_PHRASES;
  }, [isCarDetail]);

  const currentPhrase = phrases[phraseIndex % phrases.length];

  // Reacción instantánea al pasar el cursor sobre CentroAI:
  // Sale de inmediato a saludar sin mirar a los costados
  useEffect(() => {
    if (isOpen || !isCatalog) return;

    if (isHoveredTotal) {
      // Limpiar cualquier temporizador de secuencia pendiente
      if (timerRef.current) clearTimeout(timerRef.current);
      // Avanzar frase para variar el mensaje
      setPhraseIndex((prev) => (prev + 1) % phrases.length);
      // Salir inmediatamente a saludar
      setPhase('greet');
    } else {
      // Al retirar el cursor, si estaba saludando, esperar exactamente 0.5s de latencia y esconderse rápido
      if (phase === 'greet') {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          if (isHoveredTotalRef.current) return;
          setPhase('hide');
          timerRef.current = setTimeout(() => {
            if (isHoveredTotalRef.current) return;
            setPhase('hidden');
            // Programar el siguiente ciclo normal de 10s
            timerRef.current = setTimeout(() => {
              if (!isHoveredTotalRef.current) {
                runSequenceRef.current?.();
              }
            }, HIDE_INTERVAL);
          }, HIDE_DURATION);
        }, 500); // 0.5s exactos de latencia al sacar el cursor
      }
    }
  }, [isHoveredTotal, isOpen, isCatalog, phrases.length]);

  // Máquina de estados para la animación cada 10 segundos
  useEffect(() => {
    if (isOpen || !isCatalog) {
      setPhase('hidden');
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    let isMounted = true;

    const setManagedTimeout = (fn, delay) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(fn, delay);
    };

    const runSequence = () => {
      if (!isMounted || (typeof document !== 'undefined' && document.hidden)) return;
      if (isHoveredTotalRef.current) return;

      // 1. Asomarse desde el chat
      setPhase('emerge');
      setPhraseIndex((prev) => (prev + 1) % phrases.length);

      // 2. Mirar hacia la izquierda (espiando el catálogo)
      setManagedTimeout(() => {
        if (!isMounted || isHoveredTotalRef.current) return;
        setPhase('look_left');

        // 3. Mirar hacia la derecha (espiando el catálogo)
        setManagedTimeout(() => {
          if (!isMounted || isHoveredTotalRef.current) return;
          setPhase('look_right');

          // 4. Saludar efusivamente con la mano y mostrar saludo
          setManagedTimeout(() => {
            if (!isMounted || isHoveredTotalRef.current) return;
            setPhase('greet');

            // 5. Ocultarse (espera si el usuario está haciendo hover)
            const proceedToHide = () => {
              if (!isMounted) return;
              if (isHoveredTotalRef.current) {
                setManagedTimeout(proceedToHide, 800);
                return;
              }

              setPhase('hide');

              // 6. Completamente escondido tras la transición
              setManagedTimeout(() => {
                if (!isMounted || isHoveredTotalRef.current) return;
                setPhase('hidden');

                // Esperar 10 segundos para repetir el ciclo
                setManagedTimeout(() => {
                  if (!isMounted || isHoveredTotalRef.current) return;
                  runSequence();
                }, HIDE_INTERVAL);
              }, HIDE_DURATION);
            };

            setManagedTimeout(proceedToHide, GREET_DURATION);
          }, LOOK_RIGHT_DURATION);
        }, LOOK_LEFT_DURATION);
      }, EMERGE_DURATION);
    };

    runSequenceRef.current = runSequence;

    // Primer asomo tras 10 segundos en el catálogo
    setManagedTimeout(() => {
      if (isMounted && !isHoveredTotalRef.current) runSequence();
    }, HIDE_INTERVAL);

    return () => {
      isMounted = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isOpen, isCatalog, phrases.length]);

  // Si el usuario cambia de pestaña, pausar completamente para ahorrar CPU y batería
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        if (timerRef.current) clearTimeout(timerRef.current);
        if (phase !== 'hidden') {
          setPhase('hidden');
        }
      } else if (!isOpen && isCatalog) {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          if (!isHoveredTotalRef.current && !document.hidden) {
            runSequenceRef.current?.();
          }
        }, HIDE_INTERVAL);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [phase, isOpen, isCatalog]);

  const isGreeting = phase === 'greet';
  const isHidden = phase === 'hidden';
  const isHiding = phase === 'hide';

  return (
    <div
      className={`absolute bottom-[calc(100%-14px)] left-3 sm:left-4 z-0 transition-opacity ${
        isHidden ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
      onMouseEnter={() => {
        setIsHoveredSelf(true);
        isHoveredSelfRef.current = true;
      }}
      onMouseLeave={() => {
        setIsHoveredSelf(false);
        isHoveredSelfRef.current = false;
      }}
    >
      {/* Globo de Diálogo de Saludo: Solo se muestra si el usuario NO abrió el chat aún en la sesión */}
      <AnimatePresence>
        {isGreeting && !hasOpenedBefore && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 4 }}
            transition={{ type: 'spring', damping: 16, stiffness: 220 }}
            onClick={(e) => {
              e.stopPropagation();
              handleOpenChat();
            }}
            className="absolute -top-10 sm:-top-11 right-[-8px] sm:right-[-22px] whitespace-nowrap px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-full sm:rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 text-white text-[10px] sm:text-xs font-semibold shadow-2xl border border-accent-400/50 backdrop-blur-md z-30 flex items-center gap-1.5 cursor-pointer hover:border-accent-300 hover:scale-[1.02] transition-transform select-none drop-shadow-xl"
            title="Hacé click para chatear con CentroAI"
          >
            <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-accent-400 shrink-0 animate-pulse" />
            <span className="bg-gradient-to-r from-accent-300 via-amber-200 to-white bg-clip-text text-transparent">
              {currentPhrase}
            </span>
            {/* Puntero apuntando de forma precisa a la antena del robot */}
            <div className="absolute -bottom-1 right-[46px] sm:right-[66px] w-2 sm:w-2.5 h-2 sm:h-2.5 bg-slate-900 dark:bg-slate-950 rotate-45 border-r border-b border-accent-400/50" />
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
          <defs>
            {/* Degradado Chasis Blanco Titanio */}
            <linearGradient id="peekBodyGrad" x1="20" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="0.6" stopColor="#F1F5F9" />
              <stop offset="1" stopColor="#CBD5E1" />
            </linearGradient>

            {/* Degradado Torso */}
            <linearGradient id="peekTorsoGrad" x1="33" y1="58" x2="77" y2="88" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="0.75" stopColor="#E2E8F0" />
              <stop offset="1" stopColor="#94A3B8" />
            </linearGradient>

            {/* Degradado Pantalla Visor Digital OLED */}
            <linearGradient id="peekVisorGrad" x1="29" y1="24" x2="81" y2="52" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0B1120" />
              <stop offset="0.5" stopColor="#020617" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>

            {/* Degradado Cyan Neón */}
            <linearGradient id="peekCyanGrad" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#0284C7" />
            </linearGradient>

            {/* Filtro Resplandor Neón */}
            <filter id="peekGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Sombra Suave */}
            <filter id="peekSoftShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="1.8" floodColor="#0F172A" floodOpacity="0.25" />
            </filter>
          </defs>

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
          <circle cx="55" cy="72" r="5" fill="url(#peekCyanGrad)" filter="url(#peekGlowFilter)" />
          <circle cx="55" cy="72" r="2.2" fill="#FFFFFF" />

          {/* ================= BRAZO IZQUIERDO ================= */}
          {/* Brazo izquierdo que baja y manito apoyada en el borde del chat */}
          <rect x="25" y="62" width="8" height="20" rx="4" fill="#94A3B8" transform="rotate(16 25 62)" />
          {/* Manito robótica izquierda afirmada sobre el chat */}
          <ellipse cx="21" cy="82" rx="5.5" ry="3.8" fill="#334155" filter="url(#peekSoftShadow)" />
          <circle cx="21" cy="82" r="1.8" fill="#38BDF8" opacity="0.8" />

          {/* ================= BRAZO DERECHO ================= */}
          {!isGreeting ? (
            /* Cuando NO saluda: manito derecha apoyada en el borde del chat */
            <g>
              <rect x="77" y="62" width="8" height="20" rx="4" fill="#94A3B8" transform="rotate(-16 77 62)" />
              <ellipse cx="89" cy="82" rx="5.5" ry="3.8" fill="#334155" filter="url(#peekSoftShadow)" />
              <circle cx="89" cy="82" r="1.8" fill="#38BDF8" opacity="0.8" />
            </g>
          ) : (
            /* Cuando SALUDA (isGreeting): brazo levantado en alto saludando efusivamente 👋 */
            <g>
              <circle cx="83" cy="62" r="4.5" fill="#64748B" />
              <rect x="81" y="44" width="8" height="18" rx="4" fill="#94A3B8" transform="rotate(26 81 44)" />
              <circle cx="94" cy="44" r="4" fill="#475569" />

              {/* Antebrazo y mano saludando con vaivén continuo */}
              <motion.g
                animate={{ rotate: [-24, 24, -24, 24, -12] }}
                transition={{ repeat: Infinity, duration: 0.65, ease: 'easeInOut' }}
                style={{ transformOrigin: '94px 44px' }}
              >
                <rect x="90" y="26" width="8" height="18" rx="4" fill="#94A3B8" />
                <circle cx="94" cy="24" r="6.5" fill="#334155" filter="url(#peekSoftShadow)" />
                <circle cx="94" cy="24" r="3.8" fill="url(#peekCyanGrad)" filter="url(#peekGlowFilter)" />
                <circle cx="94" cy="24" r="1.6" fill="#FFFFFF" />

                {/* Deditos saludando */}
                <rect x="88" y="17" width="2.4" height="6" rx="1.2" fill="#475569" transform="rotate(-15 88 17)" />
                <rect x="92.8" y="15" width="2.4" height="7" rx="1.2" fill="#475569" />
                <rect x="97.5" y="17" width="2.4" height="6" rx="1.2" fill="#475569" transform="rotate(15 97.5 17)" />
              </motion.g>
            </g>
          )}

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
            {/* Antena superior */}
            <line x1="55" y1="17" x2="55" y2="7" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
            <circle cx="55" cy="6" r="4.5" fill="url(#peekCyanGrad)" filter="url(#peekGlowFilter)" />
            <circle cx="55" cy="6" r="2" fill="#FFFFFF" />

            {/* Onda de radio al saludar */}
            {isGreeting && (
              <circle cx="55" cy="6" r="9" stroke="#38BDF8" strokeWidth="1.2" opacity="0.6" className="animate-ping" />
            )}

            {/* Orejas / Sensores laterales */}
            <rect x="18" y="29" width="6" height="14" rx="3" fill="#64748B" />
            <circle cx="21" cy="36" r="1.8" fill="#38BDF8" filter="url(#peekGlowFilter)" />

            <rect x="86" y="29" width="6" height="14" rx="3" fill="#64748B" />
            <circle cx="89" cy="36" r="1.8" fill="#38BDF8" filter="url(#peekGlowFilter)" />

            {/* Casco del Robot */}
            <rect
              x="23"
              y="16"
              width="64"
              height="42"
              rx="18"
              fill="url(#peekBodyGrad)"
              stroke="#94A3B8"
              strokeWidth="1.8"
              filter="url(#peekSoftShadow)"
            />
            {/* Brillo curvo superior */}
            <path d="M33 20C41 18 69 18 77 20" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />

            {/* Visor digital OLED */}
            <rect
              x="29"
              y="24"
              width="52"
              height="28"
              rx="12"
              fill="url(#peekVisorGrad)"
              stroke="#1E293B"
              strokeWidth="1.5"
            />
            {/* Reflejo diagonal curvo */}
            <path d="M33 26L45 26L37 49L33 49C31 49 30 47 31 46L33 26Z" fill="#FFFFFF" opacity="0.08" />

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
              {isGreeting ? (
                /* Ojos felices sonrientes en arco (^ ^) al saludar */
                <g>
                  <path
                    d="M37 38C37 32 45 32 45 38"
                    stroke="#38BDF8"
                    strokeWidth="3"
                    strokeLinecap="round"
                    filter="url(#peekGlowFilter)"
                  />
                  <path
                    d="M65 38C65 32 73 32 73 38"
                    stroke="#38BDF8"
                    strokeWidth="3"
                    strokeLinecap="round"
                    filter="url(#peekGlowFilter)"
                  />
                </g>
              ) : (
                /* Ojos redondos brillantes curiosos que espían a los costados */
                <g>
                  {/* Ojo izquierdo */}
                  <circle cx="41" cy="38" r="5" fill="url(#peekCyanGrad)" filter="url(#peekGlowFilter)" />
                  <circle
                    cx={phase === 'look_left' ? 39.5 : phase === 'look_right' ? 42.5 : 41.8}
                    cy="36.8"
                    r="1.8"
                    fill="#FFFFFF"
                  />

                  {/* Ojo derecho */}
                  <circle cx="69" cy="38" r="5" fill="url(#peekCyanGrad)" filter="url(#peekGlowFilter)" />
                  <circle
                    cx={phase === 'look_left' ? 67.5 : phase === 'look_right' ? 70.5 : 69.8}
                    cy="36.8"
                    r="1.8"
                    fill="#FFFFFF"
                  />
                </g>
              )}
            </motion.g>

            {/* Sonrisa LED digital */}
            {isGreeting ? (
              <path
                d="M49 46C52 49 58 49 61 46"
                stroke="#38BDF8"
                strokeWidth="2.2"
                strokeLinecap="round"
                filter="url(#peekGlowFilter)"
              />
            ) : (
              <path
                d="M51 46C53 47.5 57 47.5 59 46"
                stroke="#38BDF8"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.85"
                filter="url(#peekGlowFilter)"
              />
            )}
          </motion.g>
        </svg>
      </motion.div>
    </div>
  );
}
