import React from 'react';
import { motion } from 'framer-motion';

export default function CentroAIRobot({ 
  size = 'md', 
  animated = true, 
  glow = true,
  className = '' 
}) {
  const sizeMap = {
    xs: 24,
    sm: 32,
    md: 42,
    lg: 52,
    xl: 68,
  };

  const px = sizeMap[size] || 42;

  const RobotContent = (
    <div 
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: px, height: px }}
    >
      {/* Resplandor de fondo (Neon Glow) */}
      {glow && (
        <div 
          className="absolute inset-0 rounded-full bg-gradient-to-tr from-sky-500/40 via-cyan-400/30 to-blue-600/40 blur-md -z-10 animate-pulse"
        />
      )}

      {/* SVG del Robotito CentroAI */}
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-md"
      >
        <defs>
          {/* Degradado para el cuerpo/cabeza del robot */}
          <linearGradient id="robotBody" x1="10" y1="20" x2="90" y2="90" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F8FAFC" />
            <stop offset="0.6" stopColor="#E2E8F0" />
            <stop offset="1" stopColor="#CBD5E1" />
          </linearGradient>

          {/* Degradado oscuro para el visor digital */}
          <linearGradient id="robotVisor" x1="20" y1="35" x2="80" y2="75" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0F172A" />
            <stop offset="1" stopColor="#020617" />
          </linearGradient>

          {/* Brillo de los ojos cian LED */}
          <linearGradient id="cyanGlow" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#38BDF8" />
            <stop offset="1" stopColor="#0284C7" />
          </linearGradient>

          {/* Antena beacon */}
          <linearGradient id="antennaGlow" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#38BDF8" />
            <stop offset="1" stopColor="#3B82F6" />
          </linearGradient>

          {/* Filtro de brillo suave */}
          <filter id="eyeGlowFilter" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* --- Antena superior --- */}
        <line x1="50" y1="24" x2="50" y2="13" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
        {/* Luz de la antena (pulsante) */}
        <circle cx="50" cy="11" r="5" fill="url(#antennaGlow)" filter="url(#eyeGlowFilter)" />
        <circle cx="50" cy="11" r="2.5" fill="#E0F2FE" />

        {/* --- Orejas / Sensores laterales --- */}
        <rect x="8" y="44" width="7" height="16" rx="3.5" fill="#94A3B8" />
        <rect x="85" y="44" width="7" height="16" rx="3.5" fill="#94A3B8" />

        {/* --- Cabeza del Robot (Chasis redondeado) --- */}
        <rect 
          x="14" 
          y="23" 
          width="72" 
          height="58" 
          rx="22" 
          fill="url(#robotBody)" 
          stroke="#94A3B8" 
          strokeWidth="2"
        />

        {/* Brillo superior en la cabeza (Efecto glossy) */}
        <path
          d="M26 27C34 25 66 25 74 27"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.8"
        />

        {/* --- Visor digital OLED (Pantalla negra) --- */}
        <rect 
          x="22" 
          y="34" 
          width="56" 
          height="38" 
          rx="14" 
          fill="url(#robotVisor)" 
          stroke="#334155" 
          strokeWidth="1.5"
        />

        {/* Reflejo diagonal sutil en el visor */}
        <path
          d="M26 38L42 38L32 68L26 68C24 68 23 66 24 64L26 38Z"
          fill="#FFFFFF"
          opacity="0.06"
        />

        {/* --- Ojos Digitales LED (Expresivos y luminosos) --- */}
        {/* Ojo izquierdo */}
        <circle cx="38" cy="50" r="5.5" fill="url(#cyanGlow)" filter="url(#eyeGlowFilter)" />
        <circle cx="39.5" cy="48.5" r="2" fill="#FFFFFF" opacity="0.9" />

        {/* Ojo derecho */}
        <circle cx="62" cy="50" r="5.5" fill="url(#cyanGlow)" filter="url(#eyeGlowFilter)" />
        <circle cx="63.5" cy="48.5" r="2" fill="#FFFFFF" opacity="0.9" />

        {/* --- Sonrisa LED digital sutil --- */}
        <path 
          d="M44 62C47 64 53 64 56 62" 
          stroke="#38BDF8" 
          strokeWidth="2" 
          strokeLinecap="round" 
          opacity="0.85" 
          filter="url(#eyeGlowFilter)"
        />

        {/* --- Pequeño cuello metálico inferior --- */}
        <rect x="42" y="81" width="16" height="5" rx="2.5" fill="#64748B" />
      </svg>
    </div>
  );

  if (animated) {
    return (
      <motion.div
        animate={{ y: [0, -3, 0] }}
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
