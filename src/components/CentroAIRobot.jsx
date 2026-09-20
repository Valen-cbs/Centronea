import React, { useId, useMemo } from 'react';
import { motion } from 'framer-motion';
import RobotSvgDefs, { getRobotDefIds } from './robot/RobotSvgDefs.jsx';
import RobotEyes from './robot/RobotEyes.jsx';

export default function CentroAIRobot({ 
  size = 'md', 
  animated = true, 
  glow = true,
  className = '' 
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const ids = useMemo(() => getRobotDefIds(`cai_${uid}`), [uid]);

  const sizeClasses = {
    xs: 'w-6 h-6',
    sm: 'w-8 h-8',
    md: 'w-11 h-11',
    lg: 'w-13 h-13',
    xl: 'w-16 h-16',
    responsive: 'w-8 h-8 sm:w-11 sm:h-11',
  };

  const selectedSizeClass = sizeClasses[size] || sizeClasses.md;

  const RobotContent = (
    <div 
      className={`relative inline-flex items-center justify-center select-none ${selectedSizeClass} ${className}`}
    >
      {/* Resplandor de fondo Neón (Cyan / Sky) — compositor puro: sin filter:blur, solo opacity pulsante */}
      {glow && (
        <div 
          className="absolute inset-0 rounded-full -z-10 animate-pulse"
          style={{
            background: 'radial-gradient(circle at 50% 50%, rgba(56,189,248,0.55) 0%, rgba(34,211,238,0.35) 40%, rgba(37,99,235,0.15) 70%, transparent 100%)',
          }}
        />
      )}

      {/* SVG del Rostro del Robotito CentroAI */}
      <svg
        viewBox="0 0 100 82"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-md"
      >
        <RobotSvgDefs customIds={ids} />

        {/* --- Antena superior con faro de energía --- */}
        <line x1="50" y1="20" x2="50" y2="8" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="7" r="4.5" fill={`url(#${ids.cyanGrad})`} filter={`url(#${ids.glowFilter})`} />
        <circle cx="50" cy="7" r="2" fill="#FFFFFF" />

        {/* --- Orejas / Sensores laterales --- */}
        <rect x="13" y="34" width="7" height="18" rx="3.5" fill="#64748B" />
        <circle cx="16.5" cy="43" r="2" fill="#38BDF8" filter={`url(#${ids.glowFilter})`} />

        <rect x="80" y="34" width="7" height="18" rx="3.5" fill="#64748B" />
        <circle cx="83.5" cy="43" r="2" fill="#38BDF8" filter={`url(#${ids.glowFilter})`} />

        {/* --- Cabeza del Robot (Casco aerodinámico blanco titanio) --- */}
        <rect 
          x="18" 
          y="18" 
          width="64" 
          height="46" 
          rx="20" 
          fill={`url(#${ids.bodyGrad})`} 
          stroke="#94A3B8" 
          strokeWidth="1.8"
          filter={`url(#${ids.softShadow})`}
        />

        {/* Brillo superior en la cabeza (Efecto glossy blanco brillante) */}
        <path
          d="M28 23C37 20 63 20 72 23"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* --- Visor digital OLED (Pantalla negra profunda) --- */}
        <rect 
          x="24" 
          y="27" 
          width="52" 
          height="30" 
          rx="13" 
          fill={`url(#${ids.visorGrad})`} 
          stroke="#1E293B" 
          strokeWidth="1.5"
        />

        {/* Reflejo diagonal curvo en el visor */}
        <path
          d="M28 29L40 29L32 54L28 54C26 54 25 52 26 50L28 29Z"
          fill="#FFFFFF"
          opacity="0.08"
        />

        {/* --- Ojos Digitales LED (Grandes, luminosos, cian brillante) --- */}
        <RobotEyes
          variant="neutral"
          cxLeft={37}
          cxRight={63}
          cy={42}
          radius={5.2}
          cyanGradId={ids.cyanGrad}
          glowFilterId={ids.glowFilter}
        />

        {/* --- Sonrisa LED digital sutil --- */}
        <path 
          d="M45 50C48 52.5 52 52.5 55 50" 
          stroke="#38BDF8" 
          strokeWidth="2.2" 
          strokeLinecap="round" 
          opacity="0.9" 
          filter={`url(#${ids.glowFilter})`}
        />

        {/* --- Pequeño cuello articulado --- */}
        <rect x="44" y="64" width="12" height="5" rx="2.5" fill="#475569" />
      </svg>
    </div>
  );

  if (animated) {
    return (
      <motion.div
        animate={{ y: [0, -2.5, 0] }}
        transition={{
          repeat: Infinity,
          duration: 2.8,
          ease: 'easeInOut',
        }}
        className="inline-flex"
      >
        {RobotContent}
      </motion.div>
    );
  }

  return RobotContent;
}
