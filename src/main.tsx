import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Mandatory Google Maps JS API auth / quota error interception (Case A)
if (typeof window !== 'undefined') {
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };

  const origError = console.error;
  console.error = (...args: unknown[]) => {
    const joined = args.map((a) => String(a ?? '')).join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('QuotaExceededError') ||
      joined.includes('RESOURCE_EXHAUSTED')
    ) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    origError.apply(console, args);
  };
}

createRoot(document.getElementById('root')!).render(<App />);

// Register Service Worker for seamless Offline Mode with immediate update checks
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      try {
        if (sessionStorage.getItem('deen_day_sw_reloaded_v13') === '1') return;
        sessionStorage.setItem('deen_day_sw_reloaded_v13', '1');
      } catch {
        // ignore
      }
      reloading = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/sw.js?v=13', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        });
      })
      .catch((err) => {
        console.warn('Service Worker registration skipped or failed:', err);
      });
  });
}
