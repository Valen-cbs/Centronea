import React, { useId } from 'react';
import { motion } from 'framer-motion';

export default function CentroAIRobot({ 
  size = 'md', 
  animated = true, 
  glow = true,
  className = '' 
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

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
      {/* Resplandor de fondo Neón (Cyan / Sky) */}
      {glow && (
        <div 
          className="absolute inset-0 rounded-full bg-gradient-to-tr from-sky-500/50 via-cyan-400/40 to-blue-600/40 blur-md -z-10 animate-pulse"
        />
      )}

      {/* SVG del Rostro del Robotito CentroAI (mismo diseño blanco titanio y visor OLED que la mascota animada) */}
      <svg
        viewBox="0 0 100 82"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-md"
      >
        <defs>
          {/* Chasis Blanco Titanio / Cerámica Pulida (igual al robot en movimiento) */}
          <linearGradient id={`headBody-${uid}`} x1="20" y1="15" x2="80" y2="70" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" />
            <stop offset="0.6" stopColor="#F1F5F9" />
            <stop offset="1" stopColor="#CBD5E1" />
          </linearGradient>

          {/* Pantalla Visor Digital OLED Espejada */}
          <linearGradient id={`headVisor-${uid}`} x1="24" y1="27" x2="76" y2="57" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0B1120" />
            <stop offset="0.5" stopColor="#020617" />
            <stop offset="1" stopColor="#0F172A" />
          </linearGradient>

          {/* Cyan Neón Luminoso */}
          <linearGradient id={`headCyan-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#38BDF8" />
            <stop offset="1" stopColor="#0284C7" />
          </linearGradient>

          {/* Filtro Resplandor Neón LED */}
          <filter id={`headGlow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>

          {/* Sombra Suave del Chasis */}
          <filter id={`headShadow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="1.8" floodColor="#0F172A" floodOpacity="0.25" />
          </filter>
        </defs>

        {/* --- Antena superior con faro de energía --- */}
        <line x1="50" y1="20" x2="50" y2="8" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="7" r="4.5" fill={`url(#headCyan-${uid})`} filter={`url(#headGlow-${uid})`} />
        <circle cx="50" cy="7" r="2" fill="#FFFFFF" />

        {/* --- Orejas / Sensores laterales --- */}
        <rect x="13" y="34" width="7" height="18" rx="3.5" fill="#64748B" />
        <circle cx="16.5" cy="43" r="2" fill="#38BDF8" filter={`url(#headGlow-${uid})`} />

        <rect x="80" y="34" width="7" height="18" rx="3.5" fill="#64748B" />
        <circle cx="83.5" cy="43" r="2" fill="#38BDF8" filter={`url(#headGlow-${uid})`} />

        {/* --- Cabeza del Robot (Casco aerodinámico blanco titanio) --- */}
        <rect 
          x="18" 
          y="18" 
          width="64" 
          height="46" 
          rx="20" 
          fill={`url(#headBody-${uid})`} 
          stroke="#94A3B8" 
          strokeWidth="1.8"
          filter={`url(#headShadow-${uid})`}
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
          fill={`url(#headVisor-${uid})`} 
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
        {/* Ojo izquierdo */}
        <circle cx="37" cy="42" r="5.2" fill={`url(#headCyan-${uid})`} filter={`url(#headGlow-${uid})`} />
        <circle cx="38.8" cy="40.2" r="1.8" fill="#FFFFFF" opacity="0.95" />

        {/* Ojo derecho */}
        <circle cx="63" cy="42" r="5.2" fill={`url(#headCyan-${uid})`} filter={`url(#headGlow-${uid})`} />
        <circle cx="64.8" cy="40.2" r="1.8" fill="#FFFFFF" opacity="0.95" />

        {/* --- Sonrisa LED digital sutil --- */}
        <path 
          d="M45 50C48 52.5 52 52.5 55 50" 
          stroke="#38BDF8" 
          strokeWidth="2.2" 
          strokeLinecap="round" 
          opacity="0.9" 
          filter={`url(#headGlow-${uid})`}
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
