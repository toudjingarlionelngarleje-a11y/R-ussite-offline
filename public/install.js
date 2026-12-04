/**
 * v61.0 — Guide d’installation : diagnostic réel + adaptation à l’appareil.
 *
 * Le site sert l’APK correctement ; ce script explique donc *pourquoi* un
 * téléphone peut refuser, en lisant l’environnement réel :
 *   – iPhone (APK impossible) ;
 *   – navigateur intégré (WhatsApp, Facebook, Instagram, Opera Mini) ;
 *   – mode « Économiseur de données » de Chrome (téléchargements bloqués) ;
 *   – hors ligne ; espace libre insuffisant ; navigateur sans mode hors ligne.
 * Il propose aussi l’installation directe (PWA) quand le navigateur le permet.
 */
(function () {
  var MIN_FREE_BYTES = 30 * 1024 * 1024;
  var deferredPrompt = null;

  function ua() {
    try {
      return (navigator.userAgent || '').toLowerCase();
    } catch (_) {
      return '';
    }
  }

  function device() {
    var u = ua();
    if (u.indexOf('android') >= 0) return 'android';
    if (u.indexOf('iphone') >= 0 || u.indexOf('ipod') >= 0 || u.indexOf('ipad') >= 0) return 'ios';
    if (u.indexOf('macintosh') >= 0 && u.indexOf('mobile') >= 0) return 'ios';
    return 'desktop';
  }

  function inAppBrowser() {
    var u = ua();
    if (u.indexOf('whatsapp') >= 0) return 'WhatsApp';
    if (u.indexOf('fban') >= 0 || u.indexOf('fbav') >= 0 || u.indexOf('fb_iab') >= 0) return 'Facebook';
    if (u.indexOf('instagram') >= 0) return 'Instagram';
    if (u.indexOf('opera mini') >= 0) return 'Opera Mini';
    return '';
  }

  function chromeIntent(url) {
    return 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
  }

  function connection() {
    try {
      return navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    } catch (_) {
      return null;
    }
  }

  function freeBytes() {
    return new Promise(function (resolve) {
      try {
        if (!navigator.storage || !navigator.storage.estimate) return resolve(null);
        navigator.storage.estimate().then(function (estimate) {
          if (typeof estimate.quota !== 'number' || typeof estimate.usage !== 'number') return resolve(null);
          resolve(Math.max(0, estimate.quota - estimate.usage));
        }, function () {
          resolve(null);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function isStandalone() {
    try {
      return (
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        navigator.standalone === true
      );
    } catch (_) {
      return false;
    }
  }

  function issue(level, icon, title, detail) {
    var li = document.createElement('li');
    li.className = 'diag-' + level;
    var strong = document.createElement('b');
    var badge = document.createElement('span');
    badge.className = 'diag-icon';
    badge.textContent = icon;
    strong.appendChild(badge);
    strong.appendChild(document.createTextNode(title));
    var p = document.createElement('span');
    p.className = 'diag-detail';
    p.textContent = detail;
    li.appendChild(strong);
    li.appendChild(p);
    return li;
  }

  function renderDiagnostics() {
    var list = document.getElementById('diag-list');
    if (!list) return;
    list.innerHTML = '';

    var where = device();
    var app = inAppBrowser();
    var conn = connection();
    var saveData = !!(conn && conn.saveData);
    var online = navigator.onLine !== false;
    var sw = 'serviceWorker' in navigator;

    var items = [];

    if (where === 'ios') {
      items.push([
        'blocked',
        '✕',
        'iPhone / iPad : un APK ne peut pas s’installer',
        'Apple n’accepte pas les fichiers Android. Utilise Safari → Partager → « Sur l’écran d’accueil ».',
      ]);
    }

    if (app) {
      items.push([
        'blocked',
        '✕',
        'Tu es dans ' + app + ' : ce navigateur ne peut pas installer d’application',
        'Touche « Ouvrir dans Chrome » ci-dessous, ou copie l’adresse de cette page dans Chrome.',
      ]);
    }

    if (saveData) {
      items.push([
        'blocked',
        '✕',
        'Mode « Économiseur de données » activé',
        'Chrome bloque tous les téléchargements dans ce mode. Désactive-le : Chrome ⋮ → Paramètres → Économiseur de données → Désactivé, puis recharge la page.',
      ]);
    }

    if (!online) {
      items.push(['blocked', '✕', 'Tu es hors ligne', 'Reconnecte-toi une seule fois pour télécharger le fichier.']);
    }

    freeBytes().then(function (free) {
      if (free !== null && free < MIN_FREE_BYTES) {
        items.push([
          'warning',
          '!',
          'Espace libre faible (' + Math.round(free / (1024 * 1024)) + ' Mo)',
          'Libère au moins 30 Mo avant d’installer.',
        ]);
      }
      if (!sw) {
        items.push([
          'warning',
          '!',
          'Ce navigateur ne garde pas l’application hors ligne',
          'Utilise Chrome ou Samsung Internet pour l’usage sans Internet.',
        ]);
      }
      if (items.length === 0) {
        items.push([
          'ok',
          '✓',
          isStandalone() ? 'L’application est déjà installée sur cet appareil' : 'Rien ne bloque le téléchargement',
          'Si Chrome demande « Télécharger quand même ? », accepte. Si Play Protect prévient, touche « Plus de détails » puis « Installer quand même ».',
        ]);
      }
      items.forEach(function (item) {
        list.appendChild(issue(item[0], item[1], item[2], item[3]));
      });
    });
  }

  function setupInstallButton() {
    var button = document.getElementById('pwa-install');
    var note = document.getElementById('pwa-note');
    if (!button) return;

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
      button.hidden = false;
      if (note) note.hidden = false;
    });

    button.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        button.hidden = true;
      });
    });
  }

  function adaptDevice() {
    var where = device();
    var app = inAppBrowser();
    var origin = window.location.origin;
    var apkUrl = origin + '/get/reussite-offline.apk';

    var primary = document.getElementById('apk-primary');
    var mirror = document.getElementById('apk-mirror');
    var hint = document.getElementById('device-hint');
    var title = document.getElementById('device-title');
    var block = document.getElementById('device-block');
    var iosCard = document.getElementById('ios-card');

    if (where === 'ios') {
      if (primary) primary.hidden = true;
      if (title) title.textContent = 'Installer sur l’écran d’accueil';
      if (hint) hint.textContent = 'Aucun fichier à télécharger : Safari ajoute l’application directement.';
      if (mirror) mirror.hidden = true;
      if (iosCard) iosCard.hidden = false;
      return;
    }

    if (where === 'android' && app) {
      if (title) title.textContent = 'Ouvrir la page dans Chrome';
      if (primary) {
        primary.textContent = 'Ouvrir dans Chrome';
        primary.className = 'btn chrome';
        primary.removeAttribute('download');
        primary.setAttribute('href', chromeIntent(apkUrl + '?apk=1'));
      }
      if (hint) {
        hint.textContent =
          app + ' ne peut pas installer d’application. Chrome, lui, le peut : le bouton ouvre cette page dans Chrome.';
      }
      if (block) {
        var copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'btn secondary';
        copy.textContent = 'Copier l’adresse de cette page';
        copy.addEventListener('click', function () {
          var done = function () {
            copy.textContent = 'Adresse copiée ✓';
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(window.location.href).then(done, function () {
              copy.textContent = 'Copie impossible';
            });
          } else {
            copy.textContent = window.location.href;
          }
        });
        block.appendChild(copy);
      }
    }
  }

  function boot() {
    adaptDevice();
    renderDiagnostics();
    setupInstallButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
