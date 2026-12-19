/**
 * v80.23 — tableau construit à la demande.
 *
 * Le catalogue pèse 250 000 chapitres, 150 000 cours, 150 000 fiches, autant de
 * QCM et de cartes : le construire *entièrement* avant le premier écran coûte
 * plusieurs secondes, dont la moitié en ramasse-miettes (mesuré : 7,5 s dont
 * 4,5 s de GC). Or l'écran d'ouverture n'a besoin que des matières et des
 * chapitres ; les cours, les fiches et les annales ne servent qu'une fois que
 * l'élève ouvre un contenu.
 *
 * `lazyArray(build)` rend un tableau qui se comporte exactement comme un
 * tableau normal (`Array.isArray` vrai, `.length`, `.map`, `.filter`,
 * `for…of`, indiçage, `JSON.stringify`) mais qui n'appelle `build()` qu'au
 * **premier** accès réel. Le tableau construit est ensuite conservé : un seul
 * appel, jamais deux.
 *
 * Les écritures faites avant la construction (`push`, utilisé par les contenus
 * de lycée construits à l'ouverture d'une matière) sont mises en attente puis
 * rejouées dans l'ordre au moment de la construction : rien n'est perdu, et un
 * `push` ne force pas la construction.
 */

const STATE = new WeakMap<object, { materialized: boolean }>();

export const LAZY_ARRAY_STATE = Symbol.for('reussite.lazyArray.state');

/** Indique si le tableau a réellement été construit (diagnostic et tests). */
export function isLazyMaterialized(array: unknown): boolean {
  const state = typeof array === 'object' && array !== null ? STATE.get(array) : undefined;
  return state ? state.materialized : true;
}

export function lazyArray<T>(build: () => T[]): T[] {
  let real: T[] | null = null;
  const pending: ((array: T[]) => void)[] = [];
  const state = { materialized: false };
  const materialize = (): T[] => {
    if (real === null) {
      real = build();
      state.materialized = true;
      for (const apply of pending) apply(real);
      pending.length = 0;
    }
    return real;
  };

  const target: T[] = [];
  const proxy = new Proxy(target, {
    get(_target, prop) {
      // `push` est le seul mutateur utilisé avant construction (contenus de
      // lycée ajoutés à l'ouverture d'une matière) : on le met en attente.
      if (prop === 'push') {
        return (...items: T[]): number => {
          if (real === null) {
            pending.push((array) => {
              array.push(...items);
            });
            return -1;
          }
          return real.push(...items);
        };
      }
      if (prop === LAZY_ARRAY_STATE) return state;
      const array = materialize();
      const value = Reflect.get(array, prop, array);
      // Lier les méthodes (map, filter, iterator…) au vrai tableau : sans cela
      // chaque élément passerait par le proxy, ce qui serait plus lent qu'un
      // parcours normal.
      return typeof value === 'function' ? value.bind(array) : value;
    },
    set(_target, prop, value) {
      return Reflect.set(materialize(), prop, value);
    },
    has(_target, prop) {
      return Reflect.has(materialize(), prop);
    },
    deleteProperty(_target, prop) {
      return Reflect.deleteProperty(materialize(), prop);
    },
    ownKeys() {
      return Reflect.ownKeys(materialize());
    },
    getOwnPropertyDescriptor(_target, prop) {
      const array = materialize();
      const descriptor = Reflect.getOwnPropertyDescriptor(array, prop);
      // Un descripteur non configurable serait refusé par le proxy.
      return descriptor ? { ...descriptor, configurable: true } : descriptor;
    },
  });

  STATE.set(proxy, state);
  return proxy;
}
