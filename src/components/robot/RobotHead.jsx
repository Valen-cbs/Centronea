import React from 'react';

/**
 * RobotHead - Estructura anatómica completa de la cabeza del robot CentroAI:
 * - Antena con sensor esférico y faro neón cyan
 * - Sensores auditivos / orejas laterales con indicadores LED
 * - Casco de Titanio cerámico con reflejo glossy superior y sombra
 * - Pantalla Visor Digital OLED con reflejo diagonal
 * - Ranura / boca sonriente opcional
 * - Soporte para renderizar los ojos en su interior
 */
export default function RobotHead({
  defIds,
  showPing = false,
  showMouth = false,
  centerX = 55,
  children,
}) {
  const bodyGrad = defIds?.bodyGrad ? `url(#${defIds.bodyGrad})` : 'url(#robot_bodyGrad)';
  const visorGrad = defIds?.visorGrad ? `url(#${defIds.visorGrad})` : 'url(#robot_visorGrad)';
  const cyanGrad = defIds?.cyanGrad ? `url(#${defIds.cyanGrad})` : 'url(#robot_cyanGrad)';
  const glowFilter = defIds?.glowFilter ? `url(#${defIds.glowFilter})` : 'url(#robot_glowFilter)';
  const softShadow = defIds?.softShadow ? `url(#${defIds.softShadow})` : 'url(#robot_softShadow)';

  return (
    <g>
      {/* Antena superior */}
      <line x1={centerX} y1="17" x2={centerX} y2="7" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
      <circle cx={centerX} cy="6" r="4.5" fill={cyanGrad} filter={glowFilter} />
      <circle cx={centerX} cy="6" r="2" fill="#FFFFFF" />

      {/* Onda de radio activa al saludar */}
      {showPing && (
        <circle cx={centerX} cy="6" r="9" stroke="#38BDF8" strokeWidth="1.2" opacity="0.6" className="animate-ping" />
      )}

      {/* Orejas / Sensores laterales */}
      <rect x="18" y="29" width="6" height="14" rx="3" fill="#64748B" />
      <circle cx="21" cy="36" r="1.8" fill="#38BDF8" filter={glowFilter} />

      <rect x="86" y="29" width="6" height="14" rx="3" fill="#64748B" />
      <circle cx="89" cy="36" r="1.8" fill="#38BDF8" filter={glowFilter} />

      {/* Casco del Robot */}
      <rect
        x="23"
        y="16"
        width="64"
        height="42"
        rx="18"
        fill={bodyGrad}
        stroke="#94A3B8"
        strokeWidth="1.8"
        filter={softShadow}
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
        fill={visorGrad}
        stroke="#1E293B"
        strokeWidth="1.5"
      />

      {/* Reflejo diagonal curvo del cristal */}
      <path d="M33 26L45 26L37 49L33 49C31 49 30 47 31 46L33 26Z" fill="#FFFFFF" opacity="0.08" />

      {/* Contenido interior del visor (ojos / expresiones) */}
      {children}

      {/* Boca / Ranura sonriente */}
      {showMouth && (
        <path
          d="M48 48C51 50.5 55 50.5 58 48"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinecap="round"
          filter={glowFilter}
          opacity="0.85"
        />
      )}
    </g>
  );
}
