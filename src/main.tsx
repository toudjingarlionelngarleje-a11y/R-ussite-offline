import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ensurePersistentStorage } from './lib/permissions';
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

// v56.0 — protection anti-effacement demandée silencieusement à chaque
// lancement : dans l’APK elle est déjà garantie, dans le navigateur elle est
// accordée dès que l’application est installée (sinon on réessaiera).
void ensurePersistentStorage();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
