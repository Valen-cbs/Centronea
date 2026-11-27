import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { BeforeSendEvent } from '@vercel/analytics/react';
import MainLayout from './layouts/MainLayout.jsx';

import PageLoader from './components/PageLoader.jsx';
import { ToastProvider } from './contexts/ToastContext.jsx';
import { fetchAutosRows, prefetchAdminInventory } from './services/catalogService.js';
import { loadAdminPage } from './lib/adminPages.js';

// Prefetch silencioso al cargar el bundle: precalienta el Edge CDN (/api/autos)
// y llena el queryCache para que el catálogo aparezca instantáneo en 0-20ms.
if (typeof window !== 'undefined' && window.location.pathname === '/') {
  fetchAutosRows().catch(() => {});
}

// Pre-carga inmediata del bundle de la portada para eliminar la cascada
const homePromise = import('./pages/Home.jsx');
const Home = lazy(() => homePromise);
const Analytics = lazy(() => import('@vercel/analytics/react').then(module => ({ default: module.Analytics })));
const CarDetail = lazy(() => import('./pages/CarDetail.jsx'));
const ProtectedRoute = lazy(() => import('./components/ProtectedRoute.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const AdminActivity = lazy(() => loadAdminPage('activity'));
const AdminPanel = lazy(() => loadAdminPage('panel'));
const AdminReport = lazy(() => loadAdminPage('report'));
const AdminCarousel = lazy(() => loadAdminPage('carousel'));
const AdminAgent = lazy(() => loadAdminPage('agent'));
const AdminCarEdit = lazy(() => loadAdminPage('edit'));

function filterPrivatePageViews(event: BeforeSendEvent) {
  const pathname = new URL(event.url, window.location.origin).pathname;
  return pathname === '/login' || pathname.startsWith('/admin') ? null : event;
}

export default function App() {
  const inventoryRoute = useLocation().pathname === '/admin/vehiculos';
  useEffect(() => {
    if (inventoryRoute) void prefetchAdminInventory();
  }, [inventoryRoute]);
  return (
    <Suspense fallback={<PageLoader />}>
      <ToastProvider>
        <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path="auto/:id" element={<CarDetail />} />
        </Route>

        <Route path="/login" element={<Login />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminPanel />
            </ProtectedRoute>
          }
        />
        <Route path="/admin/vehiculos" element={<ProtectedRoute><AdminPanel /></ProtectedRoute>} />
        <Route path="/admin/actividad" element={<ProtectedRoute><AdminActivity /></ProtectedRoute>} />
        <Route
          path="/admin/editar/:id"
          element={
            <ProtectedRoute>
              <AdminCarEdit />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/report"
          element={
            <ProtectedRoute>
              <AdminReport />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/carrusel"
          element={
            <ProtectedRoute>
              <AdminCarousel />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/carousel"
          element={
            <ProtectedRoute>
              <AdminCarousel />
            </ProtectedRoute>
          }
        />
        <Route path="/admin/catalogo" element={<Navigate to="/admin/carrusel?tab=catalogo" replace />} />
        <Route
          path="/admin/asesor"
          element={
            <ProtectedRoute>
              <AdminAgent />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/agente"
          element={
            <ProtectedRoute>
              <AdminAgent />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/agent"
          element={
            <ProtectedRoute>
              <AdminAgent />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Suspense fallback={null}><Analytics beforeSend={filterPrivatePageViews} /></Suspense>
    </ToastProvider>
  </Suspense>
  );
}
