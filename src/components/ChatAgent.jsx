import React, { useState, useCallback, Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle } from 'lucide-react';
import { useDraggableLauncher } from '../hooks/useDraggableLauncher.js';
import './chat/chat-launcher.css';

// La ventana se carga al abrir o anticipar la interacción.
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
  const handleOpenChat = useCallback(() => {
    setHasEverOpened(true);
    setIsOpen(true);
  }, []);

  const handleCloseChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleMouseEnter = useCallback(() => {
    prefetchChatWindow();
  }, []);


  return (
    <>
      {/* Acceso flotante a CentroAI */}
      {createPortal(
        <div
          ref={launcherRef}
          data-placement={placement.corner}
          data-minimized={placement.minimized}
          className={`centroai-launcher pointer-events-none z-40 transition-[opacity,transform] duration-200 ease-out ${
            isOpen ? 'opacity-0 translate-y-4 scale-90' : 'opacity-100 translate-y-0 scale-100'
          }`}
          onMouseEnter={handleMouseEnter}
        >
          <button
            type="button"
            {...dragHandlers}
            onClick={handleOpenChat}
            onFocus={prefetchChatWindow}
            disabled={isOpen}
            tabIndex={isOpen ? -1 : undefined}
            className={`centroai-launcher-button ${isOpen ? 'pointer-events-none' : 'pointer-events-auto'} relative z-10 flex touch-manipulation items-center gap-2.5 px-4 sm:px-5 py-3 rounded-full bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-lg border border-zinc-200 dark:border-zinc-700 group hover:bg-zinc-50 dark:hover:bg-zinc-800 active:scale-95 transition-transform transition-colors duration-200 cursor-pointer`}
            aria-label={placement.minimized ? 'Restaurar botón de CentroAI' : 'Abrir asistente virtual CentroAI'}
            title={placement.minimized ? 'Tocá para restaurar CentroAI · Arrastrá para moverlo' : 'Abrir CentroAI · Arrastrá para moverlo'}
          >
            <MessageCircle aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={1.7} />

            <div className="centroai-launcher-copy flex flex-col text-left">
              <span className="text-sm font-semibold">
                CentroAI
              </span>
              <span className="hidden sm:block text-[11px] text-zinc-500 dark:text-zinc-400 leading-none mt-1">
                Conversemos
              </span>
            </div>
          </button>
        </div>,
        document.body,
      )}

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
