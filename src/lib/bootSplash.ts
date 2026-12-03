/**
 * v57.0 — Écran d’ouverture instantané.
 *
 * L’écran est écrit en HTML/CSS dans `index.html` : il s’affiche avant même le
 * téléchargement des modules, donc l’application « s’ouvre » immédiatement.
 * Il est retiré dès que l’état local est hydraté et que l’interface est prête.
 */
export function markAppReady(): void {
  if (typeof document === 'undefined') return;
  const splash = document.getElementById('boot-splash');
  if (!splash) return;
  splash.classList.add('boot-splash--done');
  const remove = () => {
    if (splash.parentNode) splash.parentNode.removeChild(splash);
  };
  if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
    window.setTimeout(remove, 400);
  } else {
    remove();
  }
}

/** Message affiché si la préparation dépasse quelques secondes. */
export function markSlowBoot(): void {
  if (typeof document === 'undefined') return;
  const hint = document.getElementById('boot-splash-hint');
  if (hint) {
    hint.textContent =
      'Toujours en cours : la première ouverture charge les cours. Patiente encore un instant.';
  }
}
