import { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import { useAdminAuth } from '../hooks/useAdminAuth.js';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAdminAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTo = location.state?.from || '/admin';

  useEffect(() => {
    if (location.search?.includes('expired=1')) {
      setError('Tu sesión administrativa ha expirado. Por favor, iniciá sesión nuevamente.');
    }
  }, [location.search]);

  const handleChange = (field) => (event) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }));
    if (error) setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!form.email.trim() || !form.password) {
      setError('Por favor completá tu usuario y contraseña.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const result = await login(form.email, form.password);

      if (!result.ok) {
        setError(result.message);
        return;
      }

      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err?.message || 'Error de conexión con el servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 dark:bg-dm-950 px-4 py-10 sm:px-6">
      <div className="absolute left-[-4rem] top-[-2rem] h-64 w-64 rounded-full bg-accent-200/20 blur-3xl pointer-events-none" />
      <div className="absolute bottom-[-5rem] right-[-3rem] h-64 w-64 rounded-full bg-slate-300/20 blur-3xl pointer-events-none dark:bg-accent-500/5" />

      <section className="relative z-10 w-full max-w-md overflow-hidden glass-panel p-8 sm:p-10 shadow-panel">
        <div className="relative space-y-8">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-dm-400 dark:hover:text-white transition-colors group cursor-pointer"
              title="Volver a la página principal y catálogo"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
              <span>Volver al catálogo</span>
            </Link>

            <span className="inline-flex rounded-full border border-accent-500/25 bg-accent-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.25em] text-accent-600 dark:text-accent-400">
              Admin
            </span>
          </div>

          <div className="space-y-4 text-center">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dm-400">
                Centronea Automotores
              </p>
              <h1 className="font-['Fraunces'] text-3xl font-bold text-slate-950 dark:text-white">
                Ingresá a tu panel
              </h1>
              <p className="text-sm leading-6 text-slate-600 dark:text-dm-300">
                Gestioná publicaciones, stock e inventario con total control.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-semibold text-slate-700 dark:text-dm-200">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={handleChange('email')}
                autoComplete="email"
                placeholder="admin@centronea.com"
                className="field-base"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-semibold text-slate-700 dark:text-dm-200">
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                value={form.password}
                onChange={handleChange('password')}
                autoComplete="current-password"
                placeholder="Ingresá tu contraseña"
                className="field-base"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400 flex items-start gap-2.5 animate-in fade-in duration-150"
              >
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-500 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed transition-all"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Iniciando sesión...</span>
                </>
              ) : (
                <span>Ingresar al panel</span>
              )}
            </button>

            <div className="pt-2 text-center">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-accent-600 dark:text-dm-400 dark:hover:text-accent-400 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver al catálogo de vehículos</span>
              </Link>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
