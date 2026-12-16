/**
 * v60.0 — Filet de sécurité de l’écran d’ouverture + guide adapté au téléphone.
 *
 * Rôle double :
 *  1. ne JAMAIS laisser l’écran d’ouverture bloquer l’application ;
 *  2. proposer, en HTML pur, la bonne action selon l’appareil :
 *     – Android dans Chrome → télécharger l’APK (site + miroir) ;
 *     – Android dans WhatsApp/Facebook/Instagram/Opera Mini → ouvrir dans Chrome ;
 *     – iPhone/iPad → installer depuis Safari (l’APK n’existe pas sur iOS) ;
 *     – ordinateur → APK + miroir.
 *
 * Aucune dépendance : chargé en `defer`, il fonctionne même si React échoue.
 */
(function () {
  var REMOVE_AFTER_MS = 9000;
  var SHOW_GUIDE_MS = 2500;
  var APK_PATH = '/get/reussite-offline.apk';
  var MIRROR =
    'https://cdn.jsdelivr.net/gh/toudjingarlionelngarleje-a11y/R-ussite-offline@v80.18/public/get/reussite-offline.apk';
  var GUIDE_PATH = '/install.html';
  var removed = false;
  var guideShown = false;

  function splash() {
    return document.getElementById('boot-splash');
  }

  function rootHasContent() {
    var root = document.getElementById('root');
    return !!(root && root.children && root.children.length > 0);
  }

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
    if (u.indexOf('iphone') >= 0 || u.indexOf('ipod') >= 0) return 'ios';
    if (u.indexOf('ipad') >= 0) return 'ios';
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
    var rest = url.replace(/^https?:\/\//, '');
    return 'intent://' + rest + '#Intent;scheme=https;package=com.android.chrome;end';
  }

  function origin() {
    try {
      return window.location.origin;
    } catch (_) {
      return '';
    }
  }

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) node.setAttribute(key, attrs[key]);
      }
    }
    if (text) node.textContent = text;
    return node;
  }

  function note(text) {
    var p = el('p', { class: 'boot-note' }, text);
    return p;
  }

  function apkButtons(container) {
    container.appendChild(
      el(
        'a',
        {
          class: 'boot-apk',
          href: APK_PATH,
          download: 'reussite-offline.apk',
          type: 'application/vnd.android.package-archive',
          'data-testid': 'boot-apk-link',
        },
        'Télécharger l’application Android'
      )
    );
    container.appendChild(
      el(
        'a',
        { class: 'boot-mirror', href: MIRROR, rel: 'noopener noreferrer', 'data-testid': 'boot-apk-mirror' },
        'Le bouton ne réagit pas ? Autre lien (miroir)'
      )
    );
    container.appendChild(
      note(
        'Chrome peut demander « Télécharger quand même ? » : accepte. Puis ouvre le fichier dans les notifications et touche « Installer ».'
      )
    );
  }

  function buildGuide() {
    var container = document.getElementById('boot-download');
    if (!container || container.getAttribute('data-built') === '1') return container;
    container.setAttribute('data-built', '1');
    container.innerHTML = '';

    var where = device();
    var app = inAppBrowser();
    var apkUrl = origin() + APK_PATH;

    if (where === 'android' && app) {
      container.appendChild(
        note(app + ' ne peut pas installer d’application. Ouvre cette page dans Chrome :')
      );
      container.appendChild(
        el(
          'a',
          {
            class: 'boot-apk',
            href: chromeIntent(apkUrl + '?apk=1'),
            rel: 'noopener',
            'data-testid': 'boot-open-chrome',
          },
          'Ouvrir dans Chrome'
        )
      );
      container.appendChild(
        el(
          'a',
          { class: 'boot-mirror', href: MIRROR, rel: 'noopener noreferrer', 'data-testid': 'boot-apk-mirror' },
          'Autre lien direct (miroir)'
        )
      );
      container.appendChild(note('Tu peux aussi copier l’adresse de cette page dans Chrome.'));
    } else if (where === 'android') {
      apkButtons(container);
    } else if (where === 'ios') {
      container.appendChild(
        note('Sur iPhone / iPad, l’application s’installe depuis Safari, sans fichier à télécharger :')
      );
      container.appendChild(
        el('p', { class: 'boot-note-strong' }, 'Bouton Partager (carré avec une flèche) → « Sur l’écran d’accueil ».')
      );
      container.appendChild(note('Le fichier APK est réservé à Android.'));
    } else {
      apkButtons(container);
      container.appendChild(note('Sur ordinateur, tu peux aussi utiliser l’application directement dans le navigateur.'));
    }

    var guide = el(
      'a',
      { class: 'boot-mirror', href: GUIDE_PATH, 'data-testid': 'boot-install-guide' },
      'Guide d’installation pas à pas'
    );
    container.appendChild(guide);
    return container;
  }

  function showGuide() {
    var box = document.getElementById('boot-download');
    if (!box) return;
    buildGuide();
    box.hidden = false;
    guideShown = true;
  }

  function remove() {
    if (removed) return;
    removed = true;
    var node = splash();
    if (!node) return;
    node.style.pointerEvents = 'none';
    node.className += ' boot-splash--done';
    window.setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, 400);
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
    showGuide();
    var hint = document.getElementById('boot-splash-hint');
    if (hint) {
      hint.textContent =
        'L’application met plus de temps que prévu sur cet appareil. Tu peux installer la version Android, ou suivre le guide.';
    }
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
    if (/[?&#](apk|download|install)/i.test(params)) showGuide();
    window.setTimeout(function () {
      if (!guideShown) showGuide();
    }, SHOW_GUIDE_MS);
    window.setTimeout(slowBoot, REMOVE_AFTER_MS);
    tick();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
