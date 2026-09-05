import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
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

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <ConfigProvider>
          <ThemeProvider>
            <App />
          </ThemeProvider>
        </ConfigProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  </StrictMode>,
);
