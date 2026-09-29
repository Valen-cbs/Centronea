import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext.jsx';
import heroLogo from '../assets/hero-car.webp';

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [isScrolled, setIsScrolled] = useState(false);

  const [isTabHidden, setIsTabHidden] = useState(false);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange, { passive: true });
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const laserRef = useRef(null);
  const progressBarRef = useRef(null);
  const photonRef = useRef(null);

  useEffect(() => {
    let ticking = false;
    let cachedDocHeight = 0;
    let cachedTrackWidth = 0;

    const updateMeasurements = () => {
      cachedDocHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (laserRef.current) {
        cachedTrackWidth = laserRef.current.clientWidth;
      }
    };

    updateMeasurements();
    window.addEventListener('resize', updateMeasurements, { passive: true });

    const resizeObserver = typeof ResizeObserver !== 'undefined' && document.body
      ? new ResizeObserver(() => updateMeasurements())
      : null;
    if (resizeObserver && document.body) {
      resizeObserver.observe(document.body);
    }

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrollY = window.scrollY;
          const next = scrollY > 20;
          setIsScrolled((prev) => (prev !== next ? next : prev));

          if (cachedDocHeight <= 1) updateMeasurements();
          const progress = Math.min(1, Math.max(0, scrollY / cachedDocHeight));

          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${progress})`;
          }
          if (photonRef.current) {
            const width = cachedTrackWidth || window.innerWidth;
            photonRef.current.style.transform = `translate3d(${progress * width}px, 0, 0) translateX(-50%)`;
          }
          if (laserRef.current) {
            laserRef.current.style.opacity = progress > 0.012 ? '1' : '0';
          }

          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateMeasurements);
      if (resizeObserver) resizeObserver.disconnect();
    };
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
      const top = target.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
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
      <div className="section-shell landing-desktop-wide pt-2 sm:pt-3.5">
        <div className="relative">
          {/* Sombra de luz difusa que orbita detrás del header (SOLO cuando está visible y arriba del todo; se apaga al scrollear o cambiar de pestaña para liberar 100% de CPU/GPU) */}
          {!isScrolled && !isTabHidden && (
            <div
              className="absolute inset-0 pointer-events-none -z-10 overflow-visible transition-opacity duration-300"
              style={{ isolation: 'isolate', contain: 'paint', containerType: 'size' }}
            >
              <div
                className="absolute top-0 left-0 w-32 h-32 sm:w-40 sm:h-40 rounded-full pointer-events-none flex items-center justify-center animate-header-orbit"
                style={{ transform: 'translateZ(0)' }}
              >
                {/* Halo de luz pura difusa con blur-2xl: suave, sutil y 100% homogéneo */}
                <div
                  className="w-full h-full rounded-full blur-2xl pointer-events-none opacity-80 dark:opacity-90"
                  style={{
                    background: 'radial-gradient(circle, rgba(245,158,11,0.45) 0%, rgba(217,119,6,0.2) 45%, transparent 70%)',
                    transform: 'translateZ(0)',
                  }}
                />
              </div>
            </div>
          )}

          <div
            className={`glass-panel relative flex items-center justify-between gap-2 px-3 max-[359px]:gap-1 max-[359px]:px-1.5 sm:gap-4 sm:px-6 transition-[background-color,border-color,box-shadow] duration-200 ease-out overflow-hidden ${
              isScrolled
                ? 'py-2 shadow-xl shadow-slate-900/5 dark:shadow-amber-950/20 backdrop-blur-xl bg-white/90 dark:bg-dm-950/90 border-slate-300/80 dark:border-white/15'
                : 'py-2 shadow-md backdrop-blur-xl bg-white/95 dark:bg-dm-950/95'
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
                className="h-8 xs:h-9 sm:h-11 w-auto max-w-[130px] max-[359px]:max-w-[100px] xs:max-w-[155px] sm:max-w-[190px] object-contain object-left transition-transform duration-300 group-hover:scale-105"
              />
            </Link>

            {/* Navigation & Actions */}
            <nav className="flex items-center gap-1.5 max-[359px]:gap-0.5 sm:gap-2.5">
              {/* Theme toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="p-1.5 sm:p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-dm-300 dark:hover:bg-dm-800 dark:hover:text-white transition-[background-color,color,transform,opacity] active:scale-95 touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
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
                className="rounded-full bg-slate-950 px-3 py-1.5 max-[359px]:px-2 text-xs font-semibold text-white shadow-sm transition-[background-color,transform] hover:bg-slate-800 active:scale-95 touch-manipulation dark:bg-accent-500 dark:text-dm-950 dark:hover:bg-accent-400 sm:px-4 sm:py-2 sm:text-sm"
              >
                Catálogo
              </button>
              <button
                type="button"
                onClick={() => handleSectionNavigation('contacto')}
                className="rounded-full px-3 py-1.5 max-[359px]:px-1 text-xs font-medium text-slate-600 transition-[background-color,color,transform] hover:bg-slate-100 hover:text-slate-900 active:scale-95 touch-manipulation dark:text-dm-300 dark:hover:bg-dm-800 dark:hover:text-white sm:px-4 sm:py-2 sm:text-sm"
              >
                Contacto
              </button>
            </nav>

            {/* Línea Láser Neón de Progreso de Lectura con Fotón Guía (Estilo Linear / Vercel) */}
            <div
              ref={laserRef}
              style={{ opacity: 0, transition: 'opacity 0.2s ease-out' }}
              className="absolute inset-x-0 bottom-0 h-[2px] bg-slate-200/30 dark:bg-white/5 pointer-events-none overflow-visible"
            >
              {/* Haz de luz láser con gradiente ámbar a naranja y sombra difusa de neón */}
              <div
                ref={progressBarRef}
                style={{ transform: 'scaleX(0)', transformOrigin: 'left center' }}
                className="h-full w-full bg-gradient-to-r from-amber-600 via-accent-500 to-orange-400 shadow-[0_0_8px_#f59e0b,0_0_16px_rgba(245,158,11,0.7)] will-change-transform"
              />

              {/* Fotón Guía luminoso en la punta del rayo */}
              <div
                ref={photonRef}
                style={{ left: 0, transform: 'translate3d(0, 0, 0) translateX(-50%)' }}
                className="absolute -top-[2.5px] w-2 h-2 rounded-full bg-white shadow-[0_0_10px_#f59e0b,0_0_18px_#fbbf24] ring-1 ring-amber-300 z-10 flex items-center justify-center pointer-events-none will-change-transform"
              >
                <span className="w-1 h-1 rounded-full bg-accent-400" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
