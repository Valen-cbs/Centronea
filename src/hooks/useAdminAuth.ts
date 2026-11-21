import { useEffect, useState } from 'react';
import { getAdminSession, isAdminAuthenticated, loginAdmin, logoutAdmin } from '../lib/adminAuth.js';
import { useToast } from '../contexts/ToastContext.jsx';
import { adminVehicleWork } from '../services/adminVehicleWork.js';

export function useAdminAuth() {
  const { showToast } = useToast();
  const [session, setSession] = useState(() => getAdminSession());

  useEffect(() => {
    const syncAuthState = () => {
      setSession(getAdminSession());
    };

    window.addEventListener('centronea_admin_auth', syncAuthState);
    window.addEventListener('storage', syncAuthState);

    return () => {
      window.removeEventListener('centronea_admin_auth', syncAuthState);
      window.removeEventListener('storage', syncAuthState);
    };
  }, []);

  const login = async (username: string, password: string) => {
    const result = await loginAdmin(username, password);

    if (result.ok) {
      setSession(getAdminSession());
    }

    return result;
  };

  const logout = (redirectTo = '/') => {
    if (adminVehicleWork.hasPending()) {
      showToast('Esperá la confirmación del guardado para cerrar sesión.', 'info');
      return;
    }
    logoutAdmin();
    setSession(null);
    if (redirectTo && typeof window !== 'undefined') {
      window.location.replace(redirectTo);
    }
  };

  return {
    session,
    isAuthenticated: isAdminAuthenticated(),
    login,
    logout,
  };
}
