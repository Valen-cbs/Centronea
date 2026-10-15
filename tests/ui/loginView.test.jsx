/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from '../../src/pages/Login.jsx';

const mocks = vi.hoisted(() => ({ login: vi.fn() }));
beforeEach(() => {
  sessionStorage.removeItem('centronea_login_blocked_until');
  mocks.login.mockReset();
});
// Mock useAdminAuth
vi.mock('../../src/hooks/useAdminAuth.js', () => ({
  useAdminAuth: () => ({
    login: mocks.login,
  }),
}));

describe('Login View UI & Copy Refinements', () => {
  it('reemplaza el formulario por el bloqueo del servidor y lo conserva al volver a cargar la vista', async () => {
    mocks.login.mockResolvedValue({ ok: false, blocked: true, retryAfter: 120 });
    const view = render(<MemoryRouter><Login /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/^usuario$/i), { target: { value: 'admin' } });
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'incorrecta' } });
    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));
    await screen.findByRole('heading', { name: 'Acceso bloqueado por seguridad' });
    expect(screen.queryByLabelText(/^contraseña$/i)).toBeNull();
    await waitFor(() => expect(Number(sessionStorage.getItem('centronea_login_blocked_until'))).toBeGreaterThan(Date.now()));
    view.unmount();
    render(<MemoryRouter><Login /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Acceso bloqueado por seguridad' })).toBeDefined();
    expect(mocks.login).toHaveBeenCalledTimes(1);
  });
  it('renderiza título único "Panel administrativo restringido", sin duplicaciones y con acceso exclusivo para administradores', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    // Título limpio y directo sin duplicados
    expect(screen.getByRole('heading', { level: 1, name: 'Panel administrativo restringido' })).toBeDefined();

    // El divisor de acceso exclusivo
    expect(screen.getByText('Acceso exclusivo para administradores')).toBeDefined();

    // Distintivo de conexión monitoreada en la parte inferior
    expect(screen.getByText('Conexión monitoreada')).toBeDefined();

    // Enlace y badge de administración
    expect(screen.getByText('Volver al catálogo')).toBeDefined();
    expect(screen.getByText('Admin')).toBeDefined();
  });

  it('solicita únicamente Usuario y Contraseña con campos limpios sin placeholders, y NUNCA Email', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    // Debe contener Usuario y Contraseña
    const usernameInput = screen.getByLabelText(/^usuario$/i);
    const passwordInput = screen.getByLabelText(/^contraseña$/i);
    expect(usernameInput).toBeDefined();
    expect(passwordInput).toBeDefined();

    // Los campos deben estar vacíos y sin placeholders
    expect(usernameInput.value).toBe('');
    expect(usernameInput.getAttribute('placeholder')).toBeNull();
    expect(passwordInput.value).toBe('');
    expect(passwordInput.getAttribute('placeholder')).toBeNull();

    // No debe solicitar email
    expect(screen.queryByLabelText(/email/i)).toBeNull();
    expect(screen.queryByPlaceholderText(/email/i)).toBeNull();
  });

  it('muestra el aviso legal de seguridad y monitoreo en todo momento', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    expect(screen.getByText(/actividad monitoreada en todo momento/i)).toBeDefined();
    expect(screen.getByText(/intentos no autorizados serán registrados/i)).toBeDefined();
    expect(screen.getByText(/el acceso indebido será investigado y sancionado/i)).toBeDefined();
  });

  it('valida campos vacíos con mensaje de usuario y contraseña', () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const submitBtn = screen.getByRole('button', { name: /iniciar sesión/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText('Por favor completá tu usuario y contraseña.')).toBeDefined();
  });
});
