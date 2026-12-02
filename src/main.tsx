import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const isLocalAppBundle =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'file:' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === 'appassets.androidplatform.net');

// Register offline-first Service Worker when supported (site web / PWA installée).
// Dans l’APK, les fichiers sont déjà embarqués : le Service Worker est inutile.
if ('serviceWorker' in navigator && import.meta.env.PROD && !isLocalAppBundle) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
