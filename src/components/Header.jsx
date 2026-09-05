import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext.jsx';
import heroLogo from '../assets/hero-car.png';

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const handleLogoClick = (event) => {
    if (location.pathname === '/') {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      window.history.replaceState(null, '', '/');
    }
  };

  const scrollToSection = (sectionId) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSectionNavigation = (sectionId) => {
    if (location.pathname === '/') {
      scrollToSection(sectionId);
      return;
    }
    navigate(`/#${sectionId}`);
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="section-shell pt-2 sm:pt-4">
        <div className="glass-panel flex items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3">

          {/* Logo & Brand Name */}
          <Link to="/" onClick={handleLogoClick} className="flex items-center gap-2 sm:gap-3 group">
            <div className="h-9 w-20 sm:h-11 sm:w-28 flex-shrink-0 flex items-center justify-center">
              <img
                src={heroLogo}
                alt="Centronea Automotores"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="flex flex-col justify-center">
              <p className="font-['Fraunces'] text-lg font-bold leading-none tracking-tight text-slate-900 transition group-hover:text-accent-500 dark:text-white dark:group-hover:text-accent-400 sm:text-2xl sm:leading-normal">
                Centronea
              </p>
              <p className="hidden text-xs uppercase tracking-[0.28em] text-slate-500 dark:text-dm-400 sm:block">
                Venta de Autos
              </p>
            </div>
          </Link>

          {/* Navigation & Actions */}
          <nav className="flex items-center gap-1 sm:gap-2">
            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-dm-300 dark:hover:bg-dm-800 dark:hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-accent-400"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 sm:h-5 sm:w-5 text-accent-400" />
              ) : (
                <Moon className="h-4 w-4 sm:h-5 sm:w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSectionNavigation('catalogo')}
              className="rounded-full bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-accent-500 dark:text-dm-950 dark:hover:bg-accent-400 sm:px-4 sm:py-2 sm:text-sm"
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => handleSectionNavigation('contacto')}
              className="hidden sm:inline-block rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-dm-300 dark:hover:bg-dm-800 dark:hover:text-white sm:px-4 sm:py-2"
            >
              Contacto
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}
