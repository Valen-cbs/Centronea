import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { ChevronRight } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import CentroAIRobot from './CentroAIRobot.jsx';

// Carga diferida del robot que se asoma y de la ventana de chat para evitar framer-motion en la carga inicial
const CentroAIPeekingRobot = lazy(() => import('./CentroAIPeekingRobot.jsx'));
const ChatWindow = lazy(() => import('./chat/ChatWindow.jsx'));

// Precarga preventiva en segundo plano al pasar el cursor sobre el botón (0ms percibido al hacer clic)
let isChatPrefetched = false;
function prefetchChatWindow() {
  if (!isChatPrefetched && typeof window !== 'undefined') {
    isChatPrefetched = true;
    import('./chat/ChatWindow.jsx');
  }
}

export default function ChatAgent() {
  const isLanding = useLocation().pathname === '/';
  const [isOpen, setIsOpen] = useState(false);
  const [isCompactOnHome, setIsCompactOnHome] = useState(false);
  const [hasEverOpened, setHasEverOpened] = useState(false);
  const [isButtonHovered, setIsButtonHovered] = useState(false);
  const [shouldMountRobot, setShouldMountRobot] = useState(false);
  const [isPeekingAllowed, setIsPeekingAllowed] = useState(true);

  useEffect(() => {
    if (!isLanding) return;
    const updatePosition = () => {
      const compact = window.scrollY > 72;
      setIsCompactOnHome((previous) => previous === compact ? previous : compact);
    };
    updatePosition();
    window.addEventListener('scroll', updatePosition, { passive: true });
    return () => window.removeEventListener('scroll', updatePosition);
  }, [isLanding]);

  // Evita montar el robot que se asoma durante la transición de salida de la ventana (cero contención GPU/CPU)
  useEffect(() => {
    if (isOpen) {
      setIsPeekingAllowed(false);
    } else {
      const timer = setTimeout(() => setIsPeekingAllowed(true), 250);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    // Retrasar la carga de framer-motion hasta que la portada haya terminado
    // su renderizado crítico y el navegador esté en reposo (idle)
    if (typeof window === 'undefined') return;
    let timerId;
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(() => {
        timerId = setTimeout(() => setShouldMountRobot(true), 1500);
      }, { timeout: 4000 });
      return () => {
        window.cancelIdleCallback?.(handle);
        clearTimeout(timerId);
      };
    } else {
      timerId = setTimeout(() => setShouldMountRobot(true), 3000);
      return () => clearTimeout(timerId);
    }
  }, []);

  const handleOpenChat = useCallback(() => {
    setIsButtonHovered(false);
    setHasEverOpened(true);
    setIsOpen(true);
  }, []);

  const handleCloseChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleMouseEnter = useCallback(() => {
    setShouldMountRobot(true);
    setIsButtonHovered(true);
    prefetchChatWindow();
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsButtonHovered(false);
  }, []);

  return (
    <>
      {/* Botón Flotante Llamativo de CentroAI */}
      <div 
        className={`fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] sm:bottom-5 right-3 sm:right-5 z-40 transition-[opacity,transform,width] duration-300 ease-out will-change-transform ${isLanding ? `${isCompactOnHome ? 'w-[123px]' : 'w-[calc(100vw-1.5rem)]'} sm:w-auto` : ''} ${
          isOpen ? 'opacity-0 pointer-events-none translate-y-4 scale-90' : 'opacity-100 translate-y-0 scale-100'
        }`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Robot que se asoma periódicamente desde el chat al navegar por el catálogo o inmediatamente por hover */}
        {!isOpen && shouldMountRobot && isPeekingAllowed && (
          <div className={isLanding && !isCompactOnHome ? 'hidden sm:block' : ''}>
            <Suspense fallback={null}>
              <CentroAIPeekingRobot
                isOpen={isOpen}
                isHoveredExternal={isButtonHovered}
                onOpenChat={handleOpenChat}
              />
            </Suspense>
          </div>
        )}

        <button
          type="button"
          onClick={handleOpenChat}
          onFocus={prefetchChatWindow}
          className={isLanding && !isCompactOnHome
            ? 'relative z-10 flex w-full min-h-[58px] touch-manipulation items-center gap-2 rounded-[22px] border border-accent-400/30 bg-slate-900/90 px-3 py-1.5 text-white shadow-2xl shadow-accent-600/25 backdrop-blur-md transition-[transform,border-color] duration-200 cursor-pointer group hover:border-accent-400/60 hover:scale-[1.01] active:scale-[0.99] dark:bg-slate-950/90 sm:min-h-0 sm:gap-3.5 sm:rounded-full sm:pl-3 sm:pr-5 sm:py-2.5'
            : 'relative z-10 flex items-center gap-2 sm:gap-3.5 pl-2 sm:pl-3 pr-3 sm:pr-5 py-2 sm:py-2.5 rounded-full bg-slate-900/90 dark:bg-slate-950/90 text-white shadow-2xl shadow-accent-600/25 border border-accent-400/30 backdrop-blur-md group hover:border-accent-400/60 hover:scale-105 active:scale-95 transition-transform transition-colors duration-200 cursor-pointer'}
          aria-label="Abrir asistente virtual CentroAI"
        >
          {/* Anillo de resplandor animado */}
          <span className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-accent-500 via-amber-400 to-orange-500 opacity-40 blur-sm group-hover:opacity-75 transition duration-500 -z-10" />

          {/* Personaje Robotito CentroAI */}
          <div className="relative flex items-center">
            <CentroAIRobot size="responsive" glow={true} />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 sm:w-3 sm:h-3 bg-emerald-400 rounded-full ring-2 ring-slate-900 animate-pulse" />
          </div>

          <div className="flex flex-col text-left">
            <span className="text-sm font-bold bg-gradient-to-r from-accent-400 via-amber-200 to-white bg-clip-text text-transparent">
              CentroAI
            </span>
            <span className={`${isLanding && !isCompactOnHome ? 'block' : 'hidden'} sm:block text-[11px] sm:text-xs text-slate-300 dark:text-slate-400 font-medium leading-none mt-0.5`}>
              ¿Dudas con tu auto?
            </span>
          </div>
          {isLanding && !isCompactOnHome && <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-accent-300 sm:hidden" aria-hidden="true" />}
        </button>
      </div>

      {/* La ventana pesada de chat solo se monta si el usuario la abrió alguna vez en la sesión */}
      {hasEverOpened && (
        <Suspense fallback={null}>
          <ChatWindow
            isOpen={isOpen}
            onClose={handleCloseChat}
          />
        </Suspense>
      )}
    </>
  );
}
