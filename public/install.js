/**
 * v60.0 — Guide d’installation : adaptation à l’appareil.
 *
 * Sur iPhone, un APK ne sert à rien : on affiche la marche à suivre Safari.
 * Dans WhatsApp / Facebook / Instagram / Opera Mini, l’APK ne peut pas être
 * enregistré : on propose « Ouvrir dans Chrome ».
 */
(function () {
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

  function $(id) {
    return document.getElementById(id);
  }

  function boot() {
    var where = device();
    var app = inAppBrowser();
    var origin = window.location.origin;
    var apkUrl = origin + '/get/reussite-offline.apk';

    var primary = $('apk-primary');
    var mirror = $('apk-mirror');
    var hint = $('device-hint');
    var title = $('device-title');
    var block = $('device-block');
    var iosCard = $('ios-card');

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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
