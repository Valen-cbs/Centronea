/**
 * @vitest-environment happy-dom
 */
import { assertTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { requireTestValue } from '../helpers/requireTestValue.js';
import type { ComponentProps } from 'react';
import ChatMessageItem, { renderMessageContent } from '../../src/components/chat/ChatMessageItem.jsx';

describe('ChatMessageItem & renderMessageContent Unit/DOM Tests', () => {
  describe('renderMessageContent parser', () => {
    it.each([
      'https://example.invalid/?whatsapp',
      'https://wa.me.example.invalid/123',
      'https://example.invalid/wa.me',
      'https://wa.me@example.invalid/123',
    ])('mantiene externo un destino que sólo se parece a WhatsApp: %s', url => {
      render(<div>{renderMessageContent(`[Consultar](${url})`)}</div>);
      expect(screen.queryByText('Hablar con Miguel')).toBeNull();
      expect(screen.getByRole('link').getAttribute('href')).toBe(url);
    });

    it('reconstruye WhatsApp con el número oficial y tolera porcentajes en la referencia', () => {
      render(<div>{renderMessageContent('[WhatsApp](https://wa.me/000000?text=cuotas%20al%2010%25)')}</div>);
      const link = screen.getByRole('link');
      expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5493624966677\?/);
      expect(screen.getByText('Hablar con Miguel')).toBeDefined();
    });

    it('returns null if content is empty or null', () => {
      expect(renderMessageContent('')).toBeNull();
      expect(Reflect.apply(renderMessageContent, undefined, [null])).toBeNull();
    });

    it('renders bold text wrapped in strong tag', () => {
      render(<div>{renderMessageContent('Hola **Centronea** bienvenida')}</div>);
      const strong = screen.getByText('Centronea');
      expect(strong.tagName.toLowerCase()).toBe('strong');
    });

    it('renders internal car link as React Router Link', () => {
      const setIsOpen = vi.fn();
      render(
        <MemoryRouter>
          <div>{renderMessageContent('Mirá esta [Toyota Hilux](/auto/00000000-0000-4000-8000-000000000001)', setIsOpen)}</div>
        </MemoryRouter>
      );

      const link = screen.getByText('Toyota Hilux');
      expect(link).toBeDefined();
      const anchor = link.closest('a');
      assertTestValue(anchor, "anchor");
      expect(anchor.getAttribute('href')).toBe('/auto/00000000-0000-4000-8000-000000000001');

      fireEvent.click(anchor);
      expect(setIsOpen).toHaveBeenCalledWith(false);
    });

    it('agrupa fichas consecutivas y conserva sus datos y enlaces', () => {
      const close = vi.fn();
      const reply = [
        'Acá van dos opciones.',
        '- [Peugeot 208](/auto/208) - USD 14.650 / ARS $23.000.000 (40.000 km)',
        '',
        '2. **[Renault Duster](/auto/duster)** — **ARS $21.500.000** (106.000 km)',
        '¿Querés ver alguno?',
      ].join('\n');
      render(<MemoryRouter>{renderMessageContent(reply, close)}</MemoryRouter>);

      const list = screen.getByRole('list', { name: 'Vehículos del catálogo' });
      expect(list.children).toHaveLength(2);
      expect(list.textContent).toContain('USD 14.650 / ARS $23.000.000 (40.000 km)');
      expect(screen.getByText('ARS $21.500.000').tagName).toBe('STRONG');
      expect(screen.getByText('¿Querés ver alguno?')).toBeDefined();
      const link = screen.getByRole('link', { name: 'Renault Duster' });
      expect(link.getAttribute('href')).toBe('/auto/duster');
      fireEvent.click(link);
      expect(close).toHaveBeenCalledWith(false);
    });

    it('renders WhatsApp link as MiguelWhatsAppButton', () => {
      render(
        <MemoryRouter>
          <div>{renderMessageContent('[Consultar por WhatsApp](whatsapp:miguel)')}</div>
        </MemoryRouter>
      );

      expect(screen.getByText('Hablar con Miguel')).toBeDefined();
      expect(screen.getByText('Titular')).toBeDefined();
    });

    it('renders WhatsApp link with explicit query ref parameter and contextual message', () => {
      render(
        <MemoryRouter>
          <div>{renderMessageContent('[Hablar con Miguel](whatsapp:miguel?ref=permuta_208_por_corolla)')}</div>
        </MemoryRouter>
      );

      const link = screen.getByRole('link');
      const decodedHref = decodeURIComponent(requireTestValue(link.getAttribute('href'), 'link href'));
      expect(decodedHref).toContain('permutar mi 208 por el Corolla');
    });

    it('renders external link with target _blank and rel noopener noreferrer', () => {
      render(<div>{renderMessageContent('[Google Maps](https://maps.google.com)')}</div>);
      const link = screen.getByText('Google Maps');
      const anchor = link.closest('a');
      assertTestValue(anchor, "anchor");
      expect(anchor.getAttribute('href')).toBe('https://maps.google.com');
      expect(anchor.getAttribute('target')).toBe('_blank');
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
    });

    it('neutralizes malicious protocols like javascript: or data: and does not render <a> tags', () => {
      const { container } = render(
        <div>
          {renderMessageContent('[Ataque XSS](javascript:alert(1)) y [Data URI](data:text/html,<script>alert(2)</script>)')}
        </div>
      );
      expect(screen.getByText(/Ataque XSS/)).toBeDefined();
      expect(screen.getByText(/Data URI/)).toBeDefined();
      const anchors = container.querySelectorAll('a');
      expect(anchors.length).toBe(0);
    });

    it('transforms raw markdown tables into clean bullet points without pipes', () => {
      const tableMarkdown = [
        '| Motor | 1.8 Nafta |',
        '| --- | --- |',
        '| Año | 2022 |',
      ].join('\n');

      const { container } = render(<div>{renderMessageContent(tableMarkdown)}</div>);
      expect(container.textContent).not.toContain('|');
      expect(container.textContent).toContain('Motor');
      expect(container.textContent).toContain('1.8 Nafta');
      expect(container.textContent).toContain('Año');
      expect(container.textContent).toContain('2022');
    });
  });

  describe('ChatMessageItem Component', () => {
    const baseMessage: ComponentProps<typeof ChatMessageItem>['message'] = {
      id: 'msg-1',
      role: 'assistant',
      content: '¡Hola! ¿Cómo estás?',
    };

    it('renders assistant message content cleanly without robot avatar taking lateral space', () => {
      const { container } = render(
        <MemoryRouter>
          <ChatMessageItem message={baseMessage} isLast={false} />
        </MemoryRouter>
      );

      expect(screen.getByText('¡Hola! ¿Cómo estás?')).toBeDefined();
      expect(container.querySelector('svg')).toBeNull();
    });

    it('renders user message aligned appropriately', () => {
      const userMessage: ComponentProps<typeof ChatMessageItem>['message'] = {
        id: 'msg-2',
        role: 'user',
        content: 'Quiero ver una camioneta',
      };

      render(
        <MemoryRouter>
          <ChatMessageItem message={userMessage} isLast={false} />
        </MemoryRouter>
      );

      expect(screen.getByText('Quiero ver una camioneta')).toBeDefined();
    });

    it('shows regenerate button for last assistant message when not loading and messagesLength > 1', () => {
      const onRegenerate = vi.fn();
      render(
        <MemoryRouter>
          <ChatMessageItem
            message={baseMessage}
            isUser={false}
            isLast={true}
            isLoading={false}
            messagesLength={2}
            onRegenerate={onRegenerate}
          />
        </MemoryRouter>
      );

      const regenBtn = screen.getByTitle('Volver a generar otra respuesta');
      expect(regenBtn).toBeDefined();
      fireEvent.click(regenBtn);
      expect(onRegenerate).toHaveBeenCalledOnce();
    });
  });
});
