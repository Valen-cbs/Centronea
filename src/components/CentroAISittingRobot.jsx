import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Analiza la última pregunta del usuario y retorna un texto dinámico y específico para el robot
 */
export function getThinkingText(query = '') {
  if (!query || typeof query !== 'string') return 'Pensando respuesta...';
  const q = query.toLowerCase().trim();

  // Financiación / Cuotas
  if (
    q.includes('cuota') ||
    q.includes('financi') ||
    q.includes('anticipo') ||
    q.includes('credito') ||
    q.includes('crédito') ||
    q.includes('banco') ||
    q.includes('tasa') ||
    q.includes('prendario') ||
    q.includes('interes') ||
    q.includes('interés') ||
    q.includes('meses')
  ) {
    return 'Calculando financiación...';
  }

  // Permuta / Toma de usados
  if (
    q.includes('permuta') ||
    q.includes('permut') ||
    q.includes('tomar') ||
    q.includes('toman') ||
    q.includes('parte de pago') ||
    q.includes('llave por llave') ||
    q.includes('llave contra llave') ||
    q.includes('entregar mi') ||
    q.includes('mi usado')
  ) {
    return 'Analizando permuta...';
  }

  // Garantía / Estado mecánico / Papeles
  if (
    q.includes('garant') ||
    q.includes('mecanic') ||
    q.includes('mecánic') ||
    q.includes('motor') ||
    q.includes('caja') ||
    q.includes('revis') ||
    q.includes('peritaje') ||
    q.includes('papel') ||
    q.includes('transferencia') ||
    q.includes('deuda') ||
    q.includes('patente')
  ) {
    return 'Verificando garantía y estado...';
  }

  // Ubicación / Horarios / Visita
  if (
    q.includes('donde') ||
    q.includes('dónde') ||
    q.includes('ubicac') ||
    q.includes('direccion') ||
    q.includes('dirección') ||
    q.includes('horario') ||
    q.includes('abren') ||
    q.includes('abierto') ||
    q.includes('visita') ||
    q.includes('probar') ||
    q.includes('agencia')
  ) {
    return 'Consultando horarios y visita...';
  }

  // Modelos o marcas específicas
  const carKeywords = [
    'focus', 'fiesta', 'gol', 'cruze', 'cronos', 'hilux', 'ranger', '208', '2008', '308', 'amarok',
    'corolla', 'civic', 'etios', 'sandero', 'duster', 'ecosport', 'eco sport', 'suran', 'kangoo',
    'partner', 'berlingo', 'kwid', 't-cross', 'tcross', 'tracker', 'yaris', 'polo', 'virtus', 'toro',
    's10', 'saveiro', 'strada', 'compass', 'renegade', 'kicks', 'onix', 'prisma', 'spin', 'captur',
    'stepway', 'logan', 'palio', 'siena', 'argo', 'mobi', 'ka', 'sw4', 'peugeot', 'ford', 'chevrolet',
    'volkswagen', 'vw', 'toyota', 'fiat', 'renault', 'honda', 'nissan', 'jeep'
  ];
  const matchedCar = carKeywords.find((c) => q.includes(c));
  if (matchedCar) {
    const formatted = matchedCar.length <= 3 ? matchedCar.toUpperCase() : matchedCar.charAt(0).toUpperCase() + matchedCar.slice(1);
    return `Buscando datos de ${formatted}...`;
  }

  // Stock / Catálogo general
  if (
    q.includes('stock') ||
    q.includes('auto') ||
    q.includes('coche') ||
    q.includes('camioneta') ||
    q.includes('vehiculo') ||
    q.includes('vehículo') ||
    q.includes('disponib') ||
    q.includes('catalogo') ||
    q.includes('catálogo') ||
    q.includes('tenes') ||
    q.includes('tienen') ||
    q.includes('precio') ||
    q.includes('cuanto vale') ||
    q.includes('cuánto')
  ) {
    return 'Revisando stock disponible...';
  }

  return 'Pensando respuesta...';
}

/**
 * CentroAISittingRobot - Mascota interactiva premium de Centronea
 * Vive en la pantalla, sentado sobre el borde superior del chat.
 * Saluda efusivamente con su brazo en alto (wave 👋), balancea sus piernas con zapatitos LED,
 * parpadea, mira con curiosidad hacia el chat y reacciona cuando el usuario interactúa.
 */
export default function CentroAISittingRobot({
  isThinking = false,
  isListening = false,
  isSpeaking = false,
  isOpen = false,
  lastQuery = '',
  className = '',
}) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [isWaving, setIsWaving] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [speechBubble, setSpeechBubble] = useState('');
  const [clickCount, setClickCount] = useState(0);
  const [floatingHeart, setFloatingHeart] = useState(false);
  const waveTimerRef = useRef(null);
  const bubbleTimerRef = useRef(null);

  // Saludo efusivo y alegre al abrirse el chat
  useEffect(() => {
    if (isOpen) {
      clearTimeout(waveTimerRef.current);
      clearTimeout(bubbleTimerRef.current);
      setIsWaving(true);
      setSpeechBubble('¡Hola! 👋 ¿En qué te ayudo?');
      waveTimerRef.current = setTimeout(() => setIsWaving(false), 3200);
      bubbleTimerRef.current = setTimeout(() => setSpeechBubble(''), 4000);
      return () => {
        clearTimeout(waveTimerRef.current);
        clearTimeout(bubbleTimerRef.current);
      };
    }
  }, [isOpen]);

  // Parpadeo biónico natural cada 4 a 6 segundos
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 180);
    }, 4000 + Math.random() * 2000);

    return () => clearInterval(blinkInterval);
  }, []);

  // Interacción táctil o click: saluda con energía, tira frase y suelta un corazoncito/estrella
  const handleRobotClick = (e) => {
    e.stopPropagation();
    clearTimeout(waveTimerRef.current);
    clearTimeout(bubbleTimerRef.current);
    setIsWaving(true);
    setFloatingHeart(true);
    setTimeout(() => setFloatingHeart(false), 1200);

    const phrases = [
      '¡Hola de nuevo! 👋',
      '¿Buscás auto usado o nuevo? 🚗',
      '¡Preguntame por cuotas! 💳',
      '¡Tomamos tu usado en parte de pago! 🔄',
      '¡Todos con revisión y garantía! 🛡️',
      '¡Estoy acá para lo que necesites! 🤖',
      '¡Preguntame lo que quieras de nuestros autos! 🚗',
    ];
    setSpeechBubble(phrases[clickCount % phrases.length]);
    setClickCount((prev) => prev + 1);

    waveTimerRef.current = setTimeout(() => setIsWaving(false), 2600);
    bubbleTimerRef.current = setTimeout(() => setSpeechBubble(''), 3800);
  };

  const isExcited = isWaving || isHovered;

  return (
    <motion.div
      initial={{ y: 60, scale: 0.7, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      exit={{ y: 50, scale: 0.7, opacity: 0 }}
      transition={{
        type: 'spring',
        damping: 15,
        stiffness: 140,
        mass: 0.8,
      }}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      className={`relative select-none cursor-pointer group w-[105px] h-[112px] sm:w-[120px] sm:h-[128px] ${className}`}
      onClick={handleRobotClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      title="CentroAI - Tu asesor virtual (hacé click para saludar)"
    >
      {/* Mini efecto flotante al hacer click (corazón/energía que sube) */}
      <AnimatePresence>
        {floatingHeart && (
          <motion.div
            initial={{ opacity: 1, y: 0, scale: 0.6 }}
            animate={{ opacity: 0, y: -45, scale: 1.3 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="absolute top-2 right-4 text-accent-400 text-lg pointer-events-none z-50 drop-shadow-md"
          >
            ✨
          </motion.div>
        )}
      </AnimatePresence>

      {/* Globo de diálogo flotante interactivo */}
      <AnimatePresence mode="wait">
        {(speechBubble || isListening || (isThinking && !speechBubble)) && (
          <motion.div
            key={speechBubble ? `speech-${speechBubble}` : isListening ? 'listening' : 'thinking'}
            initial={{ opacity: 0, y: 4, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.92 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`absolute -top-8 sm:-top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-3.5 py-1.5 rounded-full bg-slate-900 text-white text-[11px] sm:text-xs font-semibold shadow-xl border z-40 flex items-center gap-1.5 pointer-events-none select-none ${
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
            ) : isThinking && !speechBubble ? (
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
            {/* Puntero del globo apuntando hacia el robot */}
            <div className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-slate-900 rotate-45 border-r border-b ${
              isListening ? 'border-rose-400/80' : 'border-accent-400/50'
            }`} />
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
            : 'bg-gradient-to-t from-accent-400/20 to-transparent scale-100'
        }`}
      />

      {/* SVG del Robot Sentado en el borde superior */}
      <motion.div
        animate={{
          y: isSpeaking ? [0, -2.5, 0] : isThinking ? [0, -3, 0] : [0, -1.8, 0],
        }}
        transition={{
          repeat: Infinity,
          duration: isSpeaking ? 0.8 : isThinking ? 1.2 : 3.0,
          ease: 'easeInOut',
        }}
        className="w-full h-full"
      >
        <svg
          viewBox="0 0 130 130"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-2xl"
        >
          <defs>
            {/* Chasis Blanco Titanio / Cerámica Pulida */}
            <linearGradient id="robotBodyGrad" x1="25" y1="10" x2="105" y2="100" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="0.6" stopColor="#F1F5F9" />
              <stop offset="1" stopColor="#CBD5E1" />
            </linearGradient>

            {/* Sombra suave interna del chasis */}
            <linearGradient id="robotTorsoGrad" x1="40" y1="52" x2="84" y2="88" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="0.75" stopColor="#E2E8F0" />
              <stop offset="1" stopColor="#94A3B8" />
            </linearGradient>

            {/* Pantalla Visor Digital OLED Profunda */}
            <linearGradient id="robotVisorGrad" x1="36" y1="20" x2="88" y2="50" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0B1120" />
              <stop offset="0.5" stopColor="#020617" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>

            {/* Cyan Neón Vibrante */}
            <linearGradient id="robotCyanGrad" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#0284C7" />
            </linearGradient>

            {/* Cyan Glow Filter */}
            <filter id="robotGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Filtro de sombra suave para extremidades */}
            <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#0F172A" floodOpacity="0.25" />
            </filter>
          </defs>

          {/* ================= PIERNAS COLGANDO SOBRE EL BORDE (y = 88 es el borde) ================= */}
          {/* Muslo izquierdo horizontal apoyado */}
          <rect x="40" y="83" width="16" height="8" rx="4" fill="#475569" />

          {/* Pierna izquierda colgante con balanceo alegre */}
          <motion.g
            animate={{
              rotate: isThinking ? [-9, 9, -9] : isExcited ? [-12, 12, -12] : [-5, 5, -5],
            }}
            transition={{
              repeat: Infinity,
              duration: isThinking ? 1.0 : isExcited ? 1.2 : 2.8,
              ease: 'easeInOut',
            }}
            style={{ transformOrigin: '48px 87px' }}
          >
            {/* Espinilla articulada */}
            <rect x="42" y="87" width="12" height="19" rx="5" fill="#334155" />
            {/* Zapatito robótico izquierdo */}
            <rect x="37" y="102" width="18" height="9" rx="4.5" fill="#0F172A" filter="url(#softShadow)" />
            {/* Suela de neon cyan que brilla en el marco del chat */}
            <ellipse cx="46" cy="111" rx="6" ry="1.8" fill="url(#robotCyanGrad)" filter="url(#robotGlowFilter)" />
          </motion.g>

          {/* Muslo derecho horizontal apoyado */}
          <rect x="68" y="83" width="16" height="8" rx="4" fill="#475569" />

          {/* Pierna derecha colgante con balanceo alegre desfasado */}
          <motion.g
            animate={{
              rotate: isThinking ? [9, -9, 9] : isExcited ? [12, -12, 12] : [5, -5, 5],
            }}
            transition={{
              repeat: Infinity,
              duration: isThinking ? 1.0 : isExcited ? 1.2 : 2.5,
              ease: 'easeInOut',
              delay: 0.2,
            }}
            style={{ transformOrigin: '76px 87px' }}
          >
            {/* Espinilla articulada */}
            <rect x="70" y="87" width="12" height="19" rx="5" fill="#334155" />
            {/* Zapatito robótico derecho */}
            <rect x="69" y="102" width="18" height="9" rx="4.5" fill="#0F172A" filter="url(#softShadow)" />
            {/* Suela de neon cyan */}
            <ellipse cx="78" cy="111" rx="6" ry="1.8" fill="url(#robotCyanGrad)" filter="url(#robotGlowFilter)" />
          </motion.g>

          {/* ================= TORSO SENTADO ================= */}
          {/* Cuerpo principal apoyado en el borde */}
          <rect x="36" y="52" width="52" height="36" rx="16" fill="url(#robotTorsoGrad)" stroke="#94A3B8" strokeWidth="1.8" filter="url(#softShadow)" />

          {/* Placa pectoral aerodinámica */}
          <rect x="43" y="56" width="38" height="24" rx="10" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1" />

          {/* Reactor Central de Energía (pulsa como un corazón) */}
          <motion.circle
            animate={{
              scale: isThinking ? [1, 1.25, 1] : [1, 1.1, 1],
              opacity: [0.85, 1, 0.85],
            }}
            transition={{
              repeat: Infinity,
              duration: isThinking ? 0.9 : 2.0,
              ease: 'easeInOut',
            }}
            style={{ transformOrigin: '62px 68px' }}
            cx="62"
            cy="68"
            r="6"
            fill="url(#robotCyanGrad)"
            filter="url(#robotGlowFilter)"
          />
          <circle cx="62" cy="68" r="3" fill="#FFFFFF" />

          {/* ================= BRAZO IZQUIERDO (Apoyado firmemente en el marco) ================= */}
          {/* Hombro izquierdo */}
          <circle cx="34" cy="58" r="5" fill="#64748B" />
          {/* Brazo que baja hacia el marco del chat */}
          <rect x="25" y="57" width="10" height="25" rx="5" fill="#94A3B8" transform="rotate(18 25 57)" />
          {/* Manito robótica que se agarra del borde del chat */}
          <ellipse cx="28" cy="85" rx="6.5" ry="4.5" fill="#334155" />
          <circle cx="28" cy="85" r="2" fill="#38BDF8" opacity="0.8" />

          {/* ================= BRAZO DERECHO (¡SALUDO EN ALTO BIEN CLARO! 👋) ================= */}
          {/* Cuando NO saluda: el brazo descansa tranquilo sobre el borde derecho */}
          {!isExcited && (
            <g>
              <circle cx="90" cy="58" r="5" fill="#64748B" />
              <rect x="89" y="57" width="10" height="25" rx="5" fill="#94A3B8" transform="rotate(-18 89 57)" />
              <ellipse cx="96" cy="85" rx="6.5" ry="4.5" fill="#334155" />
              <circle cx="96" cy="85" r="2" fill="#38BDF8" opacity="0.8" />
            </g>
          )}

          {/* Cuando SALUDA (isExcited): brazo LEVANTADO EN ALTO AL COSTADO DE LA CABEZA, saludando con la palma abierta */}
          {isExcited && (
            <g>
              {/* Hombro articular derecho */}
              <circle cx="90" cy="56" r="5.5" fill="#64748B" />
              
              {/* Brazo superior que sube hacia afuera */}
              <rect x="88" y="38" width="10" height="22" rx="5" fill="#94A3B8" transform="rotate(28 88 38)" />
              {/* Codo articular */}
              <circle cx="102" cy="38" r="5" fill="#475569" />

              {/* Antebrazo y mano saludando efusivamente en el aire (arriba a la derecha) */}
              <motion.g
                animate={{
                  rotate: [-20, 22, -20, 22, -20],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 0.65,
                  ease: 'easeInOut',
                }}
                style={{ transformOrigin: '102px 38px' }}
              >
                {/* Antebrazo en alto */}
                <rect x="97" y="18" width="10" height="22" rx="5" fill="#94A3B8" />

                {/* Mano abierta saludando (👋) */}
                <circle cx="102" cy="16" r="7.5" fill="#334155" filter="url(#softShadow)" />
                {/* Palma con sensor LED de saludo */}
                <circle cx="102" cy="16" r="4.5" fill="url(#robotCyanGrad)" filter="url(#robotGlowFilter)" />
                <circle cx="102" cy="16" r="2" fill="#FFFFFF" />

                {/* Deditos robóticos extendidos saludando */}
                <rect x="95" y="8" width="3" height="7" rx="1.5" fill="#475569" transform="rotate(-15 95 8)" />
                <rect x="100.5" y="6" width="3" height="8" rx="1.5" fill="#475569" />
                <rect x="106" y="8" width="3" height="7" rx="1.5" fill="#475569" transform="rotate(15 106 8)" />
              </motion.g>
            </g>
          )}

          {/* ================= CUELLO ARTICULADO ================= */}
          <rect x="54" y="47" width="16" height="7" rx="3.5" fill="#475569" />

          {/* ================= CABEZA Y VISOR OLED ================= */}
          {/* Inclinación sutil de la cabeza (expresión de curiosidad y simpatía) */}
          <motion.g
            animate={{
              rotate: isExcited ? [0, -5, 0, 5, 0] : [0, -2, 0, 2, 0],
            }}
            transition={{
              repeat: Infinity,
              duration: isExcited ? 2.2 : 4.5,
              ease: 'easeInOut',
            }}
            style={{ transformOrigin: '62px 50px' }}
          >
            {/* Antena superior con faro de energía */}
            <line x1="62" y1="14" x2="62" y2="4" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
            <circle cx="62" cy="3" r="5" fill="url(#robotCyanGrad)" filter="url(#robotGlowFilter)" />
            <circle cx="62" cy="3" r="2" fill="#FFFFFF" />

            {/* Ondas de radar de la antena cuando está pensando */}
            {isThinking && (
              <>
                <circle cx="62" cy="3" r="10" stroke="#38BDF8" strokeWidth="1.8" opacity="0.6" className="animate-ping" />
                <circle cx="62" cy="3" r="15" stroke="#0284C7" strokeWidth="1" opacity="0.3" className="animate-pulse" />
              </>
            )}

            {/* Orejitas auriculares laterales */}
            <rect x="25" y="24" width="7" height="15" rx="3.5" fill="#64748B" />
            <circle cx="28.5" cy="31.5" r="2" fill="#38BDF8" filter="url(#robotGlowFilter)" />

            <rect x="92" y="24" width="7" height="15" rx="3.5" fill="#64748B" />
            <circle cx="95.5" cy="31.5" r="2" fill="#38BDF8" filter="url(#robotGlowFilter)" />

            {/* Casco redondeado futurista */}
            <rect x="30" y="11" width="64" height="42" rx="18" fill="url(#robotBodyGrad)" stroke="#94A3B8" strokeWidth="1.8" filter="url(#softShadow)" />
            <path d="M40 15C48 13 76 13 84 15" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />

            {/* Pantalla Visor Digital OLED Negro Espejado */}
            <rect x="36" y="19" width="52" height="28" rx="12" fill="url(#robotVisorGrad)" stroke="#1E293B" strokeWidth="1.5" />
            {/* Reflejo de cristal curvo */}
            <path d="M40 21L52 21L44 44L40 44C38 44 37 42 38 41L40 21Z" fill="#FFFFFF" opacity="0.08" />

            {/* ================= OJOS DIGITALES LED EXPRESIVOS ================= */}
            {isExcited ? (
              // Ojos felices en arco (^ ^)
              <g>
                <path d="M44 33C44 27 52 27 52 33" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" filter="url(#robotGlowFilter)" />
                <path d="M72 33C72 27 80 27 80 33" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" filter="url(#robotGlowFilter)" />
                {/* Sonrisita LED alegre */}
                <path d="M57 40C59 42 65 42 67 40" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" filter="url(#robotGlowFilter)" />
              </g>
            ) : isBlinking ? (
              // Parpadeo biónico
              <g>
                <line x1="44" y1="33" x2="52" y2="33" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
                <line x1="72" y1="33" x2="80" y2="33" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
              </g>
            ) : isThinking ? (
              // Modo análisis: barra de escaneo láser tecnológica
              <g>
                <motion.rect
                  animate={{
                    x: [40, 68, 40],
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: 1.1,
                    ease: 'easeInOut',
                  }}
                  y="30"
                  width="16"
                  height="5"
                  rx="2.5"
                  fill="url(#robotCyanGrad)"
                  filter="url(#robotGlowFilter)"
                />
                <circle cx="48" cy="32.5" r="1.5" fill="#FFFFFF" />
                <circle cx="76" cy="32.5" r="1.5" fill="#FFFFFF" />
              </g>
            ) : (
              // Ojos circulares brillantes grandes (Estilo EVE / Astro Bot)
              <g>
                {/* Ojo izquierdo */}
                <circle cx="48" cy="33" r="5.5" fill="url(#robotCyanGrad)" filter="url(#robotGlowFilter)" />
                <circle cx="50" cy="31" r="2" fill="#FFFFFF" opacity="0.95" />
                {/* Ojo derecho */}
                <circle cx="76" cy="33" r="5.5" fill="url(#robotCyanGrad)" filter="url(#robotGlowFilter)" />
                <circle cx="78" cy="31" r="2" fill="#FFFFFF" opacity="0.95" />
                {/* Sonrisa sutil LED */}
                <path d="M57 41C60 42.5 64 42.5 67 41" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" opacity="0.9" filter="url(#robotGlowFilter)" />
              </g>
            )}
          </motion.g>
        </svg>
      </motion.div>
    </motion.div>
  );
}
