import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App.jsx';
import AppErrorBoundary from './components/AppErrorBoundary.jsx';
import { ConfigProvider } from './contexts/ConfigContext.jsx';
import { ThemeProvider } from './contexts/ThemeContext.jsx';
import './index.css';
import { injectSpeedInsights } from '@vercel/speed-insights';

if (typeof window !== 'undefined') {
  try {
    injectSpeedInsights();
  } catch (error) {
    console.error('Speed Insights init failed', error);
  }
}

const router = createBrowserRouter([{ path: '*', element: (
  <ConfigProvider>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </ConfigProvider>
) }]);

const root = document.getElementById('root');
if (!root) throw new Error('No se encontr? el contenedor de Centronea.');

createRoot(root).render(
  <StrictMode>
    <AppErrorBoundary>
      <RouterProvider router={router} />
    </AppErrorBoundary>
  </StrictMode>,
);
