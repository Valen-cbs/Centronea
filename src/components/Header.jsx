import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useScroll, useSpring, useTransform, motion } from 'framer-motion';
import { useTheme } from '../contexts/ThemeContext.jsx';
import heroLogo from '../assets/hero-car.webp';

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [isScrolled, setIsScrolled] = useState(false);

  // Física de scroll para el rayo láser neón
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 30,
    restDelta: 0.001,
  });

  const photonX = useTransform(smoothProgress, [0, 1], ['0%', '100%']);
  const laserOpacity = useTransform(smoothProgress, [0, 0.012], [0, 1]);
  // Opacidad inversa: visible cuando está arriba del todo sin scrollear
  const idleStarOpacity = useTransform(smoothProgress, [0, 0.02], [1, 0]);

  // Tiempos clave calibrados para que los 4 lados sean perfectamente simétricos y visibles
  // (38% arriba, 12% derecha, 38% abajo, 12% izquierda)
  const keyframeTimes = [0, 0.38, 0.5, 0.88, 1];

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const next = window.scrollY > 20;
          setIsScrolled((prev) => (prev !== next ? next : prev));
          ticking = false;
        });
        ticking = true;
      }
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
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="section-shell pt-2 sm:pt-3.5">
        <div className="relative">
          {/* Sombra de luz difusa que orbita detrás del header (SOLO cuando está arriba del todo; se apaga al scrollear para liberar 100% de CPU/GPU) */}
          {!isScrolled && (
            <motion.div
              style={{ opacity: idleStarOpacity }}
              className="absolute inset-0 pointer-events-none -z-10 overflow-visible"
            >
              <motion.div
                animate={{
                  top: ['0%', '0%', '100%', '100%', '0%'],
                  left: ['0%', '100%', '100%', '0%', '0%'],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 12,
                  ease: 'linear',
                  times: keyframeTimes,
                }}
                style={{ x: '-50%', y: '-50%', willChange: 'transform' }}
                className="absolute w-32 h-32 sm:w-40 sm:h-40 rounded-full pointer-events-none flex items-center justify-center"
              >
                {/* Halo de luz pura difusa con blur-2xl: suave, sutil y 100% homogéneo */}
                <div
                  className="w-full h-full rounded-full blur-2xl pointer-events-none opacity-80 dark:opacity-90"
                  style={{
                    background: 'radial-gradient(circle, rgba(245,158,11,0.45) 0%, rgba(217,119,6,0.2) 45%, transparent 70%)',
                  }}
                />
              </motion.div>
            </motion.div>
          )}

          <div
            className={`glass-panel relative flex items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 transition-[padding,background-color,border-color,box-shadow] duration-200 ease-out overflow-hidden ${
              isScrolled
                ? 'py-1.5 sm:py-2 shadow-xl shadow-slate-900/5 dark:shadow-amber-950/20 backdrop-blur-xl bg-white/90 dark:bg-dm-950/90 border-slate-300/80 dark:border-white/15'
                : 'py-2 sm:py-2.5 shadow-md backdrop-blur-xl bg-white/95 dark:bg-dm-950/95'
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

            {/* Línea Láser Neón de Progreso de Lectura con Fotón Guía (Estilo Linear / Vercel) */}
            <motion.div
              style={{ opacity: laserOpacity }}
              className="absolute inset-x-0 bottom-0 h-[2px] bg-slate-200/30 dark:bg-white/5 pointer-events-none overflow-visible"
            >
              {/* Haz de luz láser con gradiente ámbar a naranja y sombra difusa de neón */}
              <motion.div
                style={{ scaleX: smoothProgress, transformOrigin: 'left center' }}
                className="h-full w-full bg-gradient-to-r from-amber-600 via-accent-500 to-orange-400 shadow-[0_0_8px_#f59e0b,0_0_16px_rgba(245,158,11,0.7)] will-change-transform"
              />

              {/* Fotón Guía luminoso en la punta del rayo */}
              <motion.div
                style={{ left: photonX, x: '-50%' }}
                className="absolute -top-[2.5px] w-2 h-2 rounded-full bg-white shadow-[0_0_10px_#f59e0b,0_0_18px_#fbbf24] ring-1 ring-amber-300 z-10 flex items-center justify-center pointer-events-none will-change-[left]"
              >
                <span className="w-1 h-1 rounded-full bg-accent-400" />
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </header>
  );
}
