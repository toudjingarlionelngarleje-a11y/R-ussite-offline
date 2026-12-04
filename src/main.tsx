import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { markAppReady } from './lib/bootSplash';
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
  // v57.0 — enregistrement immédiat (et non après `load`) : les visites
  // suivantes sont servies depuis le cache beaucoup plus tôt.
  {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        // v57.0 — le catalogue se met en cache en arrière-plan, après l’ouverture.
        const requestDeferredCache = () => {
          try {
            registration.active?.postMessage({ type: 'PRECACHE_DEFERRED' });
          } catch {
            /* Service Worker pas encore actif : le filet de sécurité s’en charge */
          }
        };
        const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
          .requestIdleCallback;
        if (typeof idle === 'function') idle(requestDeferredCache, { timeout: 8000 });
        else window.setTimeout(requestDeferredCache, 4000);
      })
      .catch(() => {});
  }
}

// v56.0 — protection anti-effacement demandée silencieusement à chaque
// lancement : dans l’APK elle est déjà garantie, dans le navigateur elle est
// accordée dès que l’application est installée (sinon on réessaiera).
void ensurePersistentStorage();

// Filet de sécurité : si une erreur empêchait l’application de se monter, on ne
// laisse pas l’écran d’ouverture bloqué indéfiniment.
window.setTimeout(() => markAppReady(), 30000);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
