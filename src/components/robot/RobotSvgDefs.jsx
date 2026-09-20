import React from 'react';

/**
 * Genera el diccionario de identificadores de gradientes y filtros SVG
 * para evitar colisiones entre instancias o permitir IDs específicos.
 * 
 * @param {string} prefix
 */
export function getRobotDefIds(prefix = 'robot') {
  const p = prefix ? `${prefix}_` : '';
  return {
    bodyGrad: `${p}bodyGrad`,
    torsoGrad: `${p}torsoGrad`,
    visorGrad: `${p}visorGrad`,
    cyanGrad: `${p}cyanGrad`,
    glowFilter: `${p}glowFilter`,
    softShadow: `${p}softShadow`,
  };
}

/**
 * Componente atómico de definiciones SVG (<defs>) para la mascota Robot CentroAI.
 * Centraliza los gradientes de Chasis Blanco Titanio, Visor OLED, Neón Cyan y filtros.
 */
export default function RobotSvgDefs({ prefix = 'robot', customIds }) {
  const ids = customIds || getRobotDefIds(prefix);

  return (
    <defs>
      {/* Degradado Chasis Blanco Titanio / Cerámica Pulida */}
      <linearGradient id={ids.bodyGrad} x1="20" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFFFF" />
        <stop offset="0.6" stopColor="#F1F5F9" />
        <stop offset="1" stopColor="#CBD5E1" />
      </linearGradient>

      {/* Degradado Torso / Sombra de volumen */}
      <linearGradient id={ids.torsoGrad} x1="33" y1="58" x2="77" y2="88" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFFFF" />
        <stop offset="0.75" stopColor="#E2E8F0" />
        <stop offset="1" stopColor="#94A3B8" />
      </linearGradient>

      {/* Degradado Pantalla Visor Digital OLED Profunda */}
      <linearGradient id={ids.visorGrad} x1="29" y1="24" x2="81" y2="52" gradientUnits="userSpaceOnUse">
        <stop stopColor="#0B1120" />
        <stop offset="0.5" stopColor="#020617" />
        <stop offset="1" stopColor="#0F172A" />
      </linearGradient>

      {/* Degradado Cyan Neón Luminoso */}
      <linearGradient id={ids.cyanGrad} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#38BDF8" />
        <stop offset="1" stopColor="#0284C7" />
      </linearGradient>

      {/* Filtro Resplandor Neón LED */}
      <filter id={ids.glowFilter} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="2.2" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>

      {/* Sombra Suave */}
      <filter id={ids.softShadow} x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="2" stdDeviation="1.8" floodColor="#0F172A" floodOpacity="0.25" />
      </filter>
    </defs>
  );
}
