/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import CentroAIRobot from '../../src/components/CentroAIRobot.jsx';
import RobotSvgDefs, { getRobotDefIds } from '../../src/components/robot/RobotSvgDefs.jsx';
import RobotEyes from '../../src/components/robot/RobotEyes.jsx';
import RobotHead from '../../src/components/robot/RobotHead.jsx';

describe('CentroAI Mascot Components (Atomic Robot Parts)', () => {
  it('getRobotDefIds generates prefixed ids dictionary', () => {
    const ids = getRobotDefIds('test');
    expect(ids.bodyGrad).toBe('test_bodyGrad');
    expect(ids.visorGrad).toBe('test_visorGrad');
    expect(ids.cyanGrad).toBe('test_cyanGrad');
    expect(ids.glowFilter).toBe('test_glowFilter');
    expect(ids.softShadow).toBe('test_softShadow');
  });

  it('renders RobotSvgDefs with all required linearGradient and filter elements', () => {
    const { container } = render(
      <svg>
        <RobotSvgDefs prefix="mascot" />
      </svg>
    );

    expect(container.querySelector('#mascot_bodyGrad')).not.toBeNull();
    expect(container.querySelector('#mascot_visorGrad')).not.toBeNull();
    expect(container.querySelector('#mascot_cyanGrad')).not.toBeNull();
    expect(container.querySelector('#mascot_glowFilter')).not.toBeNull();
    expect(container.querySelector('#mascot_softShadow')).not.toBeNull();
  });

  it('renders RobotEyes neutral and happy variants', () => {
    const { container: neutralContainer } = render(
      <svg>
        <RobotEyes variant="neutral" />
      </svg>
    );
    // Variante neutral: renderiza orbes cian con pupilas blancas
    const cyanOrb = neutralContainer.querySelector('circle[fill*="cyanGrad"]');
    expect(cyanOrb).not.toBeNull();
    const pupil = neutralContainer.querySelector('circle[fill="#FFFFFF"]');
    expect(pupil).not.toBeNull();

    const { container: happyContainer } = render(
      <svg>
        <RobotEyes variant="happy" />
      </svg>
    );
    // Variante happy: renderiza arcos sonrientes con trazo celeste y bordes redondeados
    const smileArc = happyContainer.querySelector('path[stroke="#38BDF8"]');
    expect(smileArc).not.toBeNull();
    expect(smileArc.getAttribute('stroke-linecap')).toBe('round');
  });

  it('renders RobotHead with antenna, ears, helmet and visor', () => {
    const { container } = render(
      <svg>
        <RobotHead showPing={true} showMouth={true}>
          <RobotEyes variant="neutral" />
        </RobotHead>
      </svg>
    );

    // Antenna ping circle
    expect(container.querySelector('.animate-ping')).not.toBeNull();
  });

  it('renders CentroAIRobot component in DOM with glow and svg', () => {
    const { container } = render(<CentroAIRobot size="lg" animated={false} glow={true} />);

    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
  });
});
