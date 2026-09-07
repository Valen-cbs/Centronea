import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext.jsx';
import heroLogo from '../assets/hero-car.webp';

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 18);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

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
    <header className="fixed inset-x-0 top-0 z-50 transition-all duration-300">
      <div className="section-shell pt-2 sm:pt-3.5">
        <div
          className={`glass-panel flex items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 transition-all duration-300 ${
            isScrolled
              ? 'py-1.5 sm:py-2 shadow-xl shadow-slate-900/5 dark:shadow-sky-950/20 backdrop-blur-2xl bg-white/90 dark:bg-dm-950/90 border-slate-300/80 dark:border-white/15'
              : 'py-2 sm:py-2.5 shadow-md backdrop-blur-md bg-white/75 dark:bg-dm-950/75'
          }`}
        >
          {/* Logo */}
          <Link
            to="/"
            onClick={handleLogoClick}
            aria-label="Centronea Automotores"
            className="flex items-center group py-0.5 select-none"
          >
            <img
              src={heroLogo}
              alt="Centronea Automotores"
              width="190"
              height="60"
              className="h-8 xs:h-9 sm:h-11 w-auto max-w-[130px] xs:max-w-[155px] sm:max-w-[190px] object-contain object-left transition-transform duration-300 group-hover:scale-105"
            />
          </Link>

          {/* Navigation & Actions */}
          <nav className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="p-1.5 sm:p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-dm-300 dark:hover:bg-dm-800 dark:hover:text-white transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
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
              className="rounded-full bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-95 dark:bg-accent-500 dark:text-dm-950 dark:hover:bg-accent-400 sm:px-4 sm:py-2 sm:text-sm"
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => handleSectionNavigation('contacto')}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 transition-all hover:bg-slate-100 hover:text-slate-900 active:scale-95 dark:text-dm-300 dark:hover:bg-dm-800 dark:hover:text-white sm:px-4 sm:py-2 sm:text-sm"
            >
              Contacto
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}
