/**
 * v59.0 — Filet de sécurité de l’écran d’ouverture.
 *
 * Rôle : ne JAMAIS laisser un écran d’ouverture bloquer l’application, et
 * proposer le téléchargement de l’APK en HTML pur — donc même si le script
 * principal n’a pas pu démarrer (réseau lent, erreur JavaScript, stockage
 * indisponible).
 *
 * Aucune dépendance, aucun module : ce fichier est chargé en `defer`.
 */
(function () {
  var REMOVE_AFTER_MS = 9000; // l’écran disparaît au plus tard après 9 s
  var SHOW_DOWNLOAD_MS = 4000; // le lien APK direct apparaît après 4 s
  var removed = false;

  function splash() {
    return document.getElementById('boot-splash');
  }

  function rootHasContent() {
    var root = document.getElementById('root');
    return !!(root && root.children && root.children.length > 0);
  }

  function showDownload() {
    var box = document.getElementById('boot-download');
    if (!box) return;
    box.hidden = false;
    var hint = document.getElementById('boot-splash-hint');
    if (hint) {
      hint.textContent =
        'L’application met plus de temps que prévu. Tu peux installer la version Android dès maintenant.';
    }
  }

  function remove() {
    if (removed) return;
    removed = true;
    var el = splash();
    if (!el) return;
    el.style.pointerEvents = 'none'; // ne bloque plus aucun appui
    el.className += ' boot-splash--done';
    var drop = function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    window.setTimeout(drop, 400);
  }

  function tick() {
    if (removed) return;
    if (rootHasContent()) {
      remove();
      return;
    }
    window.setTimeout(tick, 200);
  }

  function slowBoot() {
    if (removed) return;
    if (rootHasContent()) {
      remove();
      return;
    }
    showDownload();
    var hint = document.getElementById('boot-splash-hint');
    if (hint) {
      hint.textContent =
        'L’application n’a pas pu démarrer sur ce navigateur. Installe la version Android juste en dessous.';
    }
    // Si l’application finit par s’ouvrir, on retire quand même l’écran.
    window.setTimeout(function () {
      if (rootHasContent()) remove();
    }, 6000);
  }

  function boot() {
    var params = '';
    try {
      params = (window.location.search || '') + (window.location.hash || '');
    } catch (_) {
      params = '';
    }
    if (/[?&#](apk|download)/i.test(params)) showDownload();

    // Le lien direct de secours ne doit jamais attendre indéfiniment.
    window.setTimeout(showDownload, SHOW_DOWNLOAD_MS);
    window.setTimeout(slowBoot, REMOVE_AFTER_MS);
    tick();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
