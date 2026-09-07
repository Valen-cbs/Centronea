import { Outlet } from 'react-router-dom';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import ChatAgent from '../components/ChatAgent.jsx';

export default function MainLayout() {
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div className="pointer-events-none absolute inset-0 bg-grid-fade opacity-70 dark:opacity-10" />
      <Header />

      <main className="relative z-10 pb-16 pt-24 sm:pt-28">
        <Outlet />
      </main>

      <Footer />
      <ChatAgent />
    </div>
  );
}

