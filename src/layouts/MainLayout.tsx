import { Suspense, lazy } from 'react';
import { Outlet } from 'react-router-dom';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';

const ChatAgent = lazy(() => import('../components/ChatAgent.jsx'));

export default function MainLayout() {
  return (
    <div className="public-layout relative min-h-screen overflow-x-clip">
      <div
        className="pointer-events-none fixed inset-0 bg-grid-fade opacity-70 dark:opacity-10"
        style={{ transform: 'translateZ(0)', contain: 'strict' }}
      />
      <a href="#contenido-principal" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:text-slate-950 focus:shadow-lg">Saltar al contenido</a>
      <Header />

      <main id="contenido-principal" tabIndex={-1} className="relative z-10 pb-8 sm:pb-12 pt-[76px] xs:pt-[80px] sm:pt-[100px]">
        <Outlet />
      </main>

      <Footer />
      <Suspense fallback={null}>
        <ChatAgent />
      </Suspense>
    </div>
  );
}

