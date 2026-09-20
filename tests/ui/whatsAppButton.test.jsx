/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import WhatsAppButton, { buildWhatsappHref } from '../../src/components/WhatsAppButton.jsx';
import { MIGUEL_WHATSAPP_PHONE } from '../../shared/constants.js';

describe('WhatsAppButton & buildWhatsappHref', () => {
  const auto = {
    marca: 'Ford',
    modelo: 'Ranger',
    anio: 2023,
  };

  describe('buildWhatsappHref', () => {
    it('returns # if auto is missing', () => {
      expect(buildWhatsappHref(null)).toBe('#');
    });

    it('generates valid whatsapp href with auto details and current url', () => {
      const href = buildWhatsappHref(auto, 'https://centronea.com/auto/123');
      expect(href).toContain(`https://wa.me/${MIGUEL_WHATSAPP_PHONE}`);
      expect(href).toContain('Ford%20Ranger%202023');
      expect(href).toContain(encodeURIComponent('https://centronea.com/auto/123'));
    });
  });

  describe('WhatsAppButton Component', () => {
    it('renders anchor with correct href, label, and target', () => {
      render(<WhatsAppButton auto={auto} url="https://centronea.com/auto/123" label="Consultar ahora" />);

      const button = screen.getByRole('link', { name: /Consultar ahora/i });
      expect(button.getAttribute('target')).toBe('_blank');
      expect(button.getAttribute('rel')).toBe('noreferrer');
      expect(button.getAttribute('href')).toContain(MIGUEL_WHATSAPP_PHONE);
    });
  });
});
