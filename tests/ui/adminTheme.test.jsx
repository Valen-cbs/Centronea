/** @vitest-environment happy-dom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import AdminHeader from '../../src/components/admin/AdminHeader.jsx';
import { ThemeProvider } from '../../src/contexts/ThemeContext.jsx';

afterEach(() => { cleanup(); localStorage.removeItem('centronea_theme'); document.documentElement.classList.remove('dark'); });
it('uses the public site theme preference and changes both the persisted theme and the document', () => {
  localStorage.setItem('centronea_theme', 'dark');
  render(<MemoryRouter><ThemeProvider><AdminHeader showSearch={false} showThemeToggle /></ThemeProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar a modo claro' }));
  expect(localStorage.getItem('centronea_theme')).toBe('light');
  expect(document.documentElement.classList.contains('dark')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar a modo oscuro' }));
  expect(localStorage.getItem('centronea_theme')).toBe('dark');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
});
it('does not expose the theme control in other admin sections', () => {
  render(<MemoryRouter><ThemeProvider><AdminHeader showSearch={false} adminView="sold" /></ThemeProvider></MemoryRouter>);
  expect(screen.queryByRole('button', { name: /Cambiar a modo/ })).toBeNull();
});
