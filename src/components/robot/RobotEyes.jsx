import React from 'react';

/**
 * Componente atómico de ojos del Robot CentroAI.
 * Soporta expresiones:
 * - 'happy': arcos sonrientes (^ ^)
 * - 'neutral' / 'curious': orbes brillantes cyan con pupilas blancas que miran al frente o a los costados.
 */
export default function RobotEyes({
  variant = 'neutral',
  cxLeft = 41,
  cxRight = 69,
  cy = 38,
  radius = 5,
  lookDirection = 'center', // 'left' | 'right' | 'center'
  cyanGradId = 'robot_cyanGrad',
  glowFilterId = 'robot_glowFilter',
}) {
  if (variant === 'happy') {
    const leftStart = cxLeft - 4;
    const leftEnd = cxLeft + 4;
    const rightStart = cxRight - 4;
    const rightEnd = cxRight + 4;

    return (
      <g>
        <path
          d={`M${leftStart} ${cy}C${leftStart} ${cy - 6} ${leftEnd} ${cy - 6} ${leftEnd} ${cy}`}
          stroke="#38BDF8"
          strokeWidth="3"
          strokeLinecap="round"
          filter={`url(#${glowFilterId})`}
        />
        <path
          d={`M${rightStart} ${cy}C${rightStart} ${cy - 6} ${rightEnd} ${cy - 6} ${rightEnd} ${cy}`}
          stroke="#38BDF8"
          strokeWidth="3"
          strokeLinecap="round"
          filter={`url(#${glowFilterId})`}
        />
      </g>
    );
  }

  const pupilOffset = lookDirection === 'left' ? -1.5 : lookDirection === 'right' ? 1.5 : 0.8;

  return (
    <g>
      {/* Ojo izquierdo */}
      <circle cx={cxLeft} cy={cy} r={radius} fill={`url(#${cyanGradId})`} filter={`url(#${glowFilterId})`} />
      <circle
        cx={cxLeft + pupilOffset}
        cy={cy - 1.2}
        r={radius * 0.36}
        fill="#FFFFFF"
        opacity="0.95"
      />

      {/* Ojo derecho */}
      <circle cx={cxRight} cy={cy} r={radius} fill={`url(#${cyanGradId})`} filter={`url(#${glowFilterId})`} />
      <circle
        cx={cxRight + pupilOffset}
        cy={cy - 1.2}
        r={radius * 0.36}
        fill="#FFFFFF"
        opacity="0.95"
      />
    </g>
  );
}
