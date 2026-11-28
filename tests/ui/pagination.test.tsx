/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Pagination, { getVisiblePageNumbers } from '../../src/components/Pagination.jsx';

describe('Pagination Unit & Component Tests', () => {
  describe('getVisiblePageNumbers', () => {
    it('returns all pages when totalPages <= maxVisible', () => {
      expect(getVisiblePageNumbers(1, 3, 5)).toEqual([1, 2, 3]);
      expect(getVisiblePageNumbers(2, 5, 5)).toEqual([1, 2, 3, 4, 5]);
    });

    it('returns sliding window centered around current page', () => {
      expect(getVisiblePageNumbers(5, 10, 5)).toEqual([3, 4, 5, 6, 7]);
    });

    it('clamps to beginning when at page 1 or 2', () => {
      expect(getVisiblePageNumbers(1, 10, 5)).toEqual([1, 2, 3, 4, 5]);
      expect(getVisiblePageNumbers(2, 10, 5)).toEqual([1, 2, 3, 4, 5]);
    });

    it('clamps to end when near last page', () => {
      expect(getVisiblePageNumbers(10, 10, 5)).toEqual([6, 7, 8, 9, 10]);
      expect(getVisiblePageNumbers(9, 10, 5)).toEqual([6, 7, 8, 9, 10]);
    });

    it('returns 3 sequential pages starting from current page when maxVisible is 3', () => {
      expect(getVisiblePageNumbers(1, 5, 3)).toEqual([1, 2, 3]);
      expect(getVisiblePageNumbers(2, 5, 3)).toEqual([2, 3, 4]);
      expect(getVisiblePageNumbers(3, 5, 3)).toEqual([3, 4, 5]);
      expect(getVisiblePageNumbers(4, 5, 3)).toEqual([3, 4, 5]);
      expect(getVisiblePageNumbers(5, 5, 3)).toEqual([3, 4, 5]);
      expect(getVisiblePageNumbers(5, 10, 3)).toEqual([5, 6, 7]);
      expect(getVisiblePageNumbers(1, 2, 3)).toEqual([1, 2]);
    });
  });

  describe('Pagination DOM Rendering', () => {
    it('renders null when totalPages <= 1', () => {
      const { container } = render(<Pagination page={1} totalPages={1} onPageChange={vi.fn()} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders page info, navigation buttons and current active page', () => {
      render(<Pagination page={2} totalPages={5} onPageChange={vi.fn()} />);

      expect(screen.getByText(/Página/i)).toBeDefined();
      expect(screen.getByText('Página 2 de 5')).toBeDefined();
      expect(screen.getAllByText('5').length).toBeGreaterThanOrEqual(1);

      const activeBtn = screen.getByRole('button', { name: '2' });
      expect(activeBtn.getAttribute('aria-current')).toBe('page');
      expect(activeBtn.hasAttribute('disabled')).toBe(true);
    });

    it('disables "Anterior" button on first page and enables "Siguiente"', () => {
      render(<Pagination page={1} totalPages={4} onPageChange={vi.fn()} />);

      const prevBtn = screen.getByRole('button', { name: 'Anterior' });
      const nextBtn = screen.getByRole('button', { name: 'Siguiente' });

      expect(prevBtn.hasAttribute('disabled')).toBe(true);
      expect(nextBtn.hasAttribute('disabled')).toBe(false);
    });

    it('disables "Siguiente" button on last page', () => {
      render(<Pagination page={4} totalPages={4} onPageChange={vi.fn()} />);

      const nextBtn = screen.getByRole('button', { name: 'Siguiente' });
      expect(nextBtn.hasAttribute('disabled')).toBe(true);
    });

    it('calls onPageChange when clicking another page or next button', () => {
      const onPageChange = vi.fn();
      render(<Pagination page={2} totalPages={5} onPageChange={onPageChange} />);

      const page3Btn = screen.getByRole('button', { name: '3' });
      fireEvent.click(page3Btn);
      expect(onPageChange).toHaveBeenCalledWith(3);

      const nextBtn = screen.getByRole('button', { name: 'Siguiente' });
      fireEvent.click(nextBtn);
      expect(onPageChange).toHaveBeenCalledWith(3);

      const prevBtn = screen.getByRole('button', { name: 'Anterior' });
      fireEvent.click(prevBtn);
      expect(onPageChange).toHaveBeenCalledWith(1);
    });

    it('handles first and last page quick jump buttons conditionally', () => {
      const onPageChange = vi.fn();
      const { rerender } = render(<Pagination page={1} totalPages={12} onPageChange={onPageChange} />);

      // On page 1: "Primera página" is not rendered, "Última página" is rendered
      expect(screen.queryByRole('button', { name: 'Primera página' })).toBeNull();
      const lastBtn = screen.getByRole('button', { name: 'Última página' });
      expect(lastBtn.textContent).toBe('…');
      expect(screen.getAllByRole('button', { name: /^\d+$/ })).toHaveLength(5);

      fireEvent.click(lastBtn);
      expect(onPageChange).toHaveBeenCalledWith(12);

      // On last page: "Última página" is not rendered, "Primera página" is rendered
      rerender(<Pagination page={12} totalPages={12} onPageChange={onPageChange} />);
      expect(screen.queryByRole('button', { name: 'Última página' })).toBeNull();
      const firstBtn = screen.getByRole('button', { name: 'Primera página' });
      expect(firstBtn).toBeDefined();

      fireEvent.click(firstBtn);
      expect(onPageChange).toHaveBeenCalledWith(1);

      // On middle page (page 3): both are rendered
      rerender(<Pagination page={6} totalPages={12} onPageChange={onPageChange} />);
      expect(screen.getByRole('button', { name: 'Primera página' })).toBeDefined();
      expect(screen.getByRole('button', { name: 'Última página' })).toBeDefined();
    });
  });
});
