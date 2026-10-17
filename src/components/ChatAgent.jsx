import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import CentroAIRobot from './CentroAIRobot.jsx';
import { useDraggableLauncher } from '../hooks/useDraggableLauncher.js';
import './chat/chat-launcher.css';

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
  const { launcherRef, placement, dragHandlers } = useDraggableLauncher();
  const [isOpen, setIsOpen] = useState(false);
  const [hasEverOpened, setHasEverOpened] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(() => {
    try { return sessionStorage.getItem('centroai_peek_has_interacted') === 'true'; } catch { return false; }
  });
  const [shouldMountRobot, setShouldMountRobot] = useState(false);
  const [isPeekingAllowed, setIsPeekingAllowed] = useState(true);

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
    setHasInteracted(true);
    try { sessionStorage.setItem('centroai_peek_has_interacted', 'true'); } catch {}
    setHasEverOpened(true);
    setIsOpen(true);
  }, []);

  const handleCloseChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleMouseEnter = useCallback(() => {
    setShouldMountRobot(true);
    prefetchChatWindow();
  }, []);


  return (
    <>
      {/* Botón Flotante Llamativo de CentroAI */}
      {createPortal(<div className="centroai-launcher-layer">
        <div
          ref={launcherRef}
          data-placement={placement.corner}
          data-minimized={placement.minimized}
          className={`centroai-launcher pointer-events-none z-40 transition-[opacity,transform] duration-200 ease-out ${
            isOpen ? 'opacity-0 translate-y-4 scale-90' : 'opacity-100 translate-y-0 scale-100'
          }`}
          onMouseEnter={handleMouseEnter}
        >
          {/* Robot que se asoma periódicamente desde el chat al navegar por el catálogo solo antes de la primera interacción */}
          {!isOpen && !hasInteracted && shouldMountRobot && isPeekingAllowed && (
            <Suspense fallback={null}>
              <CentroAIPeekingRobot
                isOpen={isOpen}
              />
            </Suspense>
          )}

          <button
            type="button"
            {...dragHandlers}
            onClick={handleOpenChat}
            onFocus={prefetchChatWindow}
            disabled={isOpen}
            tabIndex={isOpen ? -1 : undefined}
            className={`centroai-launcher-button ${isOpen ? 'pointer-events-none' : 'pointer-events-auto'} relative z-10 flex touch-manipulation items-center gap-2 sm:gap-3.5 pl-2 sm:pl-3 pr-3 sm:pr-5 py-2 sm:py-2.5 rounded-full bg-slate-900/90 dark:bg-slate-950/90 text-white shadow-2xl shadow-accent-600/25 border border-accent-400/30 backdrop-blur-md group hover:border-accent-400/60 hover:scale-105 active:scale-95 transition-transform transition-colors duration-200 cursor-pointer`}
            aria-label={placement.minimized ? 'Restaurar botón de CentroAI' : 'Abrir asistente virtual CentroAI'}
            title={placement.minimized ? 'Tocá para restaurar CentroAI o arrastralo a una esquina' : 'Abrir CentroAI · Arrastrá a una esquina o al borde para minimizar'}
          >
            {/* Anillo de resplandor animado */}
            <span className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-accent-500 via-amber-400 to-orange-500 opacity-40 blur-sm group-hover:opacity-75 transition duration-500 -z-10" />

            {/* Personaje Robotito CentroAI */}
            <div className="relative flex items-center">
              <CentroAIRobot size="responsive" glow={true} />
            </div>

            <div className="centroai-launcher-copy flex flex-col text-left">
              <span className="text-sm font-bold bg-gradient-to-r from-accent-400 via-amber-200 to-white bg-clip-text text-transparent">
                CentroAI
              </span>
              <span className="hidden sm:block text-[11px] sm:text-xs text-slate-300 dark:text-slate-400 font-medium leading-none mt-0.5">
                ¿Dudas con tu auto?
              </span>
            </div>
          </button>
        </div>
      </div>, document.body)}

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
