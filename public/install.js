/**
 * v62.0 — Guide d’installation : téléchargement DANS la page, diagnostic réel
 * et adaptation à l’appareil.
 *
 * Le site sert l’APK correctement ; ce script explique donc *pourquoi* un
 * téléphone peut refuser, en lisant l’environnement réel :
 *   – iPhone (APK impossible) ;
 *   – navigateur intégré (WhatsApp, Facebook, Instagram, Opera Mini) ;
 *   – mode « Économiseur de données » de Chrome (téléchargements bloqués) ;
 *   – sans connexion ; espace libre insuffisant ; navigateur sans stockage local.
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
      items.push(['blocked', '✕', 'Tu es sans connexion', 'Reconnecte-toi une seule fois pour télécharger le fichier.']);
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
          'Ce navigateur ne garde pas l’application installée',
          'Utilise Chrome ou Samsung Internet pour installer l’application.',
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

  /* ------------------------------------------------------------------
   * v62.0 — téléchargement DANS la page
   *
   * Le bouton classique laisse le navigateur décider : quand il refuse, rien
   * ne se passe et l’utilisateur ne comprend pas. Ici, le script récupère le
   * fichier lui-même, affiche les octets reçus, vérifie la taille et
   * l’empreinte SHA-256, puis l’enregistre. Trois adresses sont essayées
   * (site, fichier versionné, miroir GitHub) avant d’abandonner.
   * ------------------------------------------------------------------ */
  var MIN_APK_BYTES = 1000000;

  function mirrorUrl() {
    var link = document.getElementById('apk-mirror');
    return (link && link.getAttribute('href')) || '';
  }

  /**
   * v80.3 — le second fichier essayé était figé sur la v70 : cette adresse ne
   * correspondait plus à rien, et la tentative retombait sur une redirection
   * (voire sur une page HTML). Les adresses sont désormais lues dans le
   * manifeste publié (`/app-release.json`) ; sans réseau, le lien stable suffit.
   */
  var releaseManifest = null;

  function apkSources() {
    var origin = window.location.origin;
    var manifest = releaseManifest && releaseManifest.apk ? releaseManifest.apk : null;
    var stable = origin + (manifest && manifest.path ? manifest.path : '/get/reussite-offline.apk');
    var sources = [{ label: 'lien du site', url: stable }];
    if (manifest && manifest.versionedPath) {
      sources.push({ label: 'fichier de la version ' + (manifest.version || releaseManifest.code), url: origin + manifest.versionedPath });
    }
    var mirror = mirrorUrl();
    if (mirror) sources.push({ label: 'miroir GitHub', url: mirror });
    return sources;
  }

  /** v80.3 — la page se corrige elle-même : empreinte, taille et version publiées. */
  async function loadReleaseManifest() {
    try {
      var response = await fetch('/app-release.json', { cache: 'no-store' });
      if (!response.ok) return null;
      var type = (response.headers.get('content-type') || '').toLowerCase();
      if (type.indexOf('json') < 0) return null;
      var parsed = await response.json();
      if (!parsed || !parsed.apk) return null;
      releaseManifest = parsed;
      var sha = document.getElementById('sha-line');
      if (sha && parsed.apk.sha256) sha.textContent = parsed.apk.sha256;
      var version = document.getElementById('apk-version-line');
      if (version && parsed.version) version.textContent = 'Version ' + parsed.version;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  /**
   * v80.33 — dans l'application installée, le manifeste de version n'est pas
   * embarqué (c'est voulu : sinon l'application se comparerait à elle-même).
   * Sans manifeste, l'empreinte écrite en dur dans cette page ne décrit pas
   * l'APK de l'appareil : on la masque plutôt que d'afficher un chiffre faux.
   * Sur le site, le manifeste répond et l'empreinte reste exacte.
   */
  function hideStaleFingerprint() {
    var sha = document.getElementById('sha-line');
    var version = document.getElementById('apk-version-line');
    var localApp =
      location.protocol === 'file:' ||
      location.hostname === '127.0.0.1' ||
      location.hostname.indexOf('appassets') >= 0;
    if (!localApp) return;
    if (sha) sha.textContent = 'empreinte publiée sur le site (voir /get/reussite-offline.apk.sha256)';
    if (version) version.textContent = 'Application installée';
  }

  function expectedSha() {
    var line = document.getElementById('sha-line');
    if (!line) return '';
    return (line.textContent || '').trim().toLowerCase();
  }

  function setProgress(ratio) {
    var bar = document.getElementById('apk-inpage-bar');
    var wrap = document.getElementById('apk-inpage-progress');
    if (wrap) wrap.hidden = false;
    if (bar) bar.style.width = Math.max(4, Math.min(100, Math.round(ratio * 100))) + '%';
  }

  function setStatus(text, kind) {
    var status = document.getElementById('apk-inpage-status');
    if (!status) return;
    status.textContent = text;
    status.className = kind || '';
  }

  function megaBytes(bytes) {
    if (!bytes) return '0 Mo';
    var mo = bytes / (1024 * 1024);
    return (mo >= 10 ? mo.toFixed(0) : mo.toFixed(1)).replace('.', ',') + ' Mo';
  }

  async function fetchApk(url) {
    var response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    var type = (response.headers.get('content-type') || '').toLowerCase();
    if (type.indexOf('text/html') >= 0) throw new Error('page HTML au lieu du fichier');
    var total = Number(response.headers.get('content-length') || 0) || null;
    var blob;
    if (response.body && typeof response.body.getReader === 'function') {
      var reader = response.body.getReader();
      var chunks = [];
      var received = 0;
      for (;;) {
        var step = await reader.read();
        if (step.done) break;
        if (step.value) {
          chunks.push(step.value);
          received += step.value.byteLength;
          setProgress(total ? received / total : 0.5);
          setStatus('Réception : ' + megaBytes(received) + (total ? ' sur ' + megaBytes(total) : ''));
        }
      }
      blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
    } else {
      blob = await response.blob();
      setProgress(0.9);
      setStatus('Réception : ' + megaBytes(blob.size));
    }
    return blob;
  }

  async function sha256Of(blob) {
    try {
      if (!window.crypto || !window.crypto.subtle) return null;
      var buffer = await blob.arrayBuffer();
      var digest = await window.crypto.subtle.digest('SHA-256', buffer);
      return Array.prototype.map
        .call(new Uint8Array(digest), function (byte) {
          return ('0' + byte.toString(16)).slice(-2);
        })
        .join('');
    } catch (_) {
      return null;
    }
  }

  function saveBlob(blob) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'reussite-offline.apk';
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      try {
        URL.revokeObjectURL(url);
      } catch (_) {
        /* rien */
      }
    }, 60000);
  }

  function setupInPageDownload() {
    var button = document.getElementById('apk-inpage');
    if (!button) return;
    if (typeof window.fetch !== 'function' || !window.URL || typeof URL.createObjectURL !== 'function') {
      button.hidden = true;
      return;
    }

    var running = false;
    button.addEventListener('click', async function () {
      if (running) return;
      running = true;
      button.disabled = true;
      button.textContent = 'Téléchargement en cours…';
      setProgress(0.04);
      setStatus('Connexion au serveur…');
      var sources = apkSources();
      var failures = [];
      for (var index = 0; index < sources.length; index += 1) {
        var source = sources[index];
        try {
          setStatus('Téléchargement depuis le ' + source.label + '…');
          var blob = await fetchApk(source.url);
          if (!blob || blob.size < MIN_APK_BYTES) throw new Error('fichier incomplet (' + blob.size + ' octets)');
          setProgress(0.95);
          setStatus('Vérification de l’empreinte…');
          var digest = await sha256Of(blob);
          var expected = expectedSha();
          if (digest && expected && digest !== expected) throw new Error('empreinte différente de celle publiée');
          setProgress(1);
          saveBlob(blob);
          setStatus(
            'Fichier reçu et vérifié (' + megaBytes(blob.size) + '). Ouvre la notification de téléchargement, touche reussite-offline.apk puis Installer.',
            'ok'
          );
          button.textContent = 'Télécharger à nouveau';
          button.disabled = false;
          running = false;
          return;
        } catch (error) {
          failures.push(source.label + ' : ' + (error && error.message ? error.message : 'échec'));
        }
      }
      setProgress(1);
      setStatus(
        'Téléchargement impossible (' + failures.join(' · ') + '). Utilise le lien direct ci-dessous ou ouvre cette page dans Chrome.',
        'err'
      );
      button.textContent = 'Réessayer';
      button.disabled = false;
      running = false;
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
      var inpage = document.getElementById('apk-inpage');
      if (inpage) inpage.hidden = true;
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
    setupInPageDownload();
    // Les adresses de téléchargement et l’empreinte viennent du manifeste ; la
    // page reste utilisable si le réseau est absent (valeurs statiques).
    loadReleaseManifest().then((manifest) => {
      if (!manifest) hideStaleFingerprint();
    });
    renderDiagnostics();
    setupInstallButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
