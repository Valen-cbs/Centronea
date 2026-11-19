import type { ChangeEvent, FormEvent } from 'react';
import { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  Loader2,
  AlertCircle,
  ArrowLeft,
  ShieldAlert,
  User,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { useAdminAuth } from '../hooks/useAdminAuth.js';

const BLOCK_KEY = 'centronea_login_blocked_until';
function readBlockedUntil() {
  try { return Number(sessionStorage.getItem(BLOCK_KEY)) || 0; } catch { return 0; }
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAdminAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [blockedUntil, setBlockedUntil] = useState(readBlockedUntil);

  useEffect(() => {
    if (!blockedUntil) return undefined;
    try { sessionStorage.setItem(BLOCK_KEY, String(blockedUntil)); } catch { /* El servidor mantiene el bloqueo. */ }
    const timer = setTimeout(() => {
      setBlockedUntil(0);
      try { sessionStorage.removeItem(BLOCK_KEY); } catch { /* Almacenamiento opcional. */ }
    }, Math.max(0, blockedUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [blockedUntil]);

  const redirectTo = location.state?.from || '/admin';

  useEffect(() => {
    if (location.search?.includes('expired=1')) {
      setError('Tu sesión administrativa ha expirado. Por favor, iniciá sesión nuevamente.');
    }
  }, [location.search]);

  const handleChange = (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }));
    if (error) setError('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || blockedUntil > Date.now()) return;

    if (!form.username.trim() || !form.password) {
      setError('Por favor completá tu usuario y contraseña.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const result = await login(form.username.trim(), form.password);

      if (!result.ok) {
        if (result.blocked) {
          setForm({ username: '', password: '' });
          setBlockedUntil(Date.now() + result.retryAfter * 1000);
          return;
        }
        setError(result.message);
        return;
      }

      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError((err instanceof Error && err.message) || 'Error de conexión con el servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (blockedUntil > Date.now()) return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-[#09090b] px-4 py-8">
      <section role="alert" aria-labelledby="login-blocked-title" className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-500/25 bg-white dark:bg-dm-900 p-6 sm:p-8 shadow-sm">
        <ShieldAlert aria-hidden="true" className="mb-4 h-8 w-8 text-rose-600 dark:text-rose-400" />
        <h1 id="login-blocked-title" className="text-xl font-semibold text-slate-900 dark:text-white">Acceso bloqueado por seguridad</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-dm-300">Se superó el límite de intentos de inicio de sesión. El acceso administrativo desde esta dirección IP está temporalmente bloqueado.</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-dm-300">Los intentos quedaron registrados por los controles de seguridad. Los intentos de acceso no autorizado podrán ser investigados y, cuando corresponda, denunciados ante las autoridades competentes.</p>
        <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-dm-400">Podrás volver a intentar después de las {new Date(blockedUntil).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}. Recargar la página no levanta el bloqueo.</p>
        <Link to="/" className="mt-6 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-700 dark:text-dm-200"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Volver al catálogo</Link>
      </section>
    </main>
  );

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-50 dark:bg-[#09090b] px-4 py-8 sm:px-6">
      {/* Resplandor ambiental ámbar / naranja superior */}
      <div className="absolute top-[-5rem] left-1/2 -translate-x-1/2 h-96 w-96 sm:h-[450px] sm:w-[500px] rounded-full bg-accent-500/10 dark:bg-accent-500/20 blur-[120px] pointer-events-none" />

      {/* Resplandor ambiental difuso inferior */}
      <div className="absolute bottom-[-4rem] right-[-2rem] h-80 w-80 rounded-full bg-amber-600/10 dark:bg-amber-600/15 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-[-3rem] left-[-3rem] h-72 w-72 rounded-full bg-orange-700/[0.06] dark:bg-orange-700/10 blur-[100px] pointer-events-none" />

      <div className="relative z-10 isolate w-full max-w-md">
        {/* Halo sutil detrás de la tarjeta */}
        <div className="absolute inset-0 pointer-events-none -z-10 flex items-center justify-center">
          <div
            className="w-full h-full rounded-[2.5rem] blur-2xl opacity-60 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.06) 60%, transparent 100%)',
            }}
          />
        </div>

        <section className="relative z-10 w-full overflow-hidden rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#141416] p-5 sm:p-8 shadow-lg shadow-slate-900/5 dark:shadow-[0_12px_50px_rgba(0,0,0,0.2)]">
          <div className="relative space-y-6 sm:space-y-7">
            {/* Cabecera de navegación */}
            <div className="flex items-center justify-between">
              <Link
                to="/"
                className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors group cursor-pointer touch-manipulation"
                title="Volver a la página principal y catálogo"
              >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                <span>Volver al catálogo</span>
              </Link>

              <span className="inline-flex rounded-full border border-accent-500/30 bg-accent-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.25em] text-accent-600 dark:text-accent-400">
                Admin
              </span>
            </div>

            {/* Identidad y alerta de acceso */}
            <div className="space-y-2 text-center">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Centronea
              </h1>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-accent-500/30 to-transparent" />
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Acceso de administración
                </span>
                <div className="h-px flex-1 bg-gradient-to-r from-transparent via-accent-500/30 to-transparent" />
              </div>
            </div>

            {/* Formulario de credenciales */}
            <form onSubmit={handleSubmit} noValidate className="space-y-4 sm:space-y-5">
              {/* Campo Usuario */}
              <div className="space-y-1.5">
                <label
                  htmlFor="username"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Usuario
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-accent-400/80 pointer-events-none" />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    value={form.username}
                    onChange={handleChange('username')}
                    autoComplete="username"
                    className="w-full rounded-xl sm:rounded-2xl border border-slate-200 dark:border-accent-500/25 bg-slate-100/80 dark:bg-slate-950/80 pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/25 transition"
                  />
                </div>
              </div>

              {/* Campo Contraseña */}
              <div className="space-y-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-accent-400/80 pointer-events-none" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={handleChange('password')}
                    autoComplete="current-password"
                    className="w-full rounded-xl sm:rounded-2xl border border-slate-200 dark:border-accent-500/25 bg-slate-100/80 dark:bg-slate-950/80 pl-10 pr-11 py-3 text-sm text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/25 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer touch-manipulation"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Mensaje de error */}
              {error && (
                <div
                  role="alert"
                  className="rounded-xl sm:rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs sm:text-sm text-rose-600 dark:text-rose-300 flex items-start gap-2.5 animate-in fade-in duration-150"
                >
                  <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Botón de ingreso con glow naranja / ámbar */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-11 py-3 px-4 rounded-xl font-semibold text-sm text-amber-950 bg-gradient-to-r from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 active:scale-[0.98] border border-amber-400/60 shadow-sm shadow-amber-500/15 flex items-center justify-center gap-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Ingresando...</span>
                  </>
                ) : (
                  <>
                    <span>Iniciar sesión</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Indicador de conexión monitoreada */}
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <ShieldAlert className="w-3.5 h-3.5 text-accent-500 shrink-0" />
              <span>Conexión monitoreada</span>
            </div>

            {/* Aviso de seguridad disuasivo */}
            <div className="rounded-xl border border-slate-200/80 dark:border-white/[.08] bg-slate-50 dark:bg-white/[.03] px-3.5 py-3 sm:px-4 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-500 shrink-0" />
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed space-y-0.5 text-left">
                <p>Actividad monitoreada en todo momento.</p>
                <p>Intentos no autorizados serán registrados.</p>
                <p>El acceso indebido será investigado y sancionado.</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
