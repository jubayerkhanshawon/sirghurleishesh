import {createRoot} from 'react-dom/client';
import './index.css';

const root = createRoot(document.getElementById('root')!);
root.render(<div className="grid min-h-screen place-items-center bg-[#090d12] text-sm text-emerald-200">Opening exam hall…</div>);
if (window.location.pathname.replace(/\/$/, '') === '/admin') {
  void import('./components/AdminPanel').then(({default: AdminPanel}) => root.render(<AdminPanel />));
} else {
  void import('./App').then(({default: App}) => root.render(<App />));
}

// Register after the page has loaded so offline caching does not delay the first frame.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.location.pathname.replace(/\/$/, '') !== '/admin') {
  const registerWorker = () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        const checkForUpdate = () => {
          if (document.visibilityState === 'visible') void registration.update().catch(() => {});
        };
        checkForUpdate();
        document.addEventListener('visibilitychange', checkForUpdate);
      })
      .catch(() => {
        // The online game remains playable if the browser blocks service workers.
      });
  };
  if (document.readyState === 'complete') registerWorker();
  else window.addEventListener('load', registerWorker, { once: true });
}
