/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from '../../src/pages/Login.jsx';

// Mock useAdminAuth
vi.mock('../../src/hooks/useAdminAuth.js', () => ({
  useAdminAuth: () => ({
    login: vi.fn(),
  }),
}));

describe('Login View UI & Copy Refinements', () => {
  it('renderiza título "Panel administrativo", sin subtítulo redundante y con advertencia de acceso restringido', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    // Título limpio y directo
    expect(screen.getByRole('heading', { level: 1, name: 'Panel administrativo' })).toBeDefined();

    // El texto largo y abrumador fue eliminado
    expect(screen.queryByText(/gestioná publicaciones, stock e inventario/i)).toBeNull();

    // Distintivo de seguridad disuasivo
    expect(screen.getByText(/acceso restringido · conexión monitoreada/i)).toBeDefined();

    // Enlace y badge de administración
    expect(screen.getByText('Volver al catálogo')).toBeDefined();
    expect(screen.getByText('Admin')).toBeDefined();
  });
});
