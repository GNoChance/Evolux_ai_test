import { useCallback, useEffect, useRef, useState } from 'react';
import { surChangement } from './services';

type Etat<T> = { data: T | undefined; erreur: Error | undefined; chargement: boolean };

/** Lit une donnée via un service et se recharge à chaque écriture locale. */
export function useData<T>(lire: () => Promise<T>, deps: unknown[]): Etat<T> & { recharger: () => void } {
  const [etat, setEtat] = useState<Etat<T>>({ data: undefined, erreur: undefined, chargement: true });
  const lireRef = useRef(lire);
  lireRef.current = lire;

  const recharger = useCallback(() => {
    let actif = true;
    lireRef
      .current()
      .then((data) => actif && setEtat({ data, erreur: undefined, chargement: false }))
      .catch((e: unknown) => actif && setEtat((s) => ({ ...s, erreur: e instanceof Error ? e : new Error(String(e)), chargement: false })));
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    const annuler = recharger();
    const desabonner = surChangement(() => recharger());
    return () => {
      annuler();
      desabonner();
    };
  }, [recharger]);

  return { ...etat, recharger };
}

/** Vrai quand l'onglet est réellement à l'écran (pas en arrière-plan). */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible');
  useEffect(() => {
    const maj = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', maj);
    return () => document.removeEventListener('visibilitychange', maj);
  }, []);
  return visible;
}

/** Heure courante, rafraîchie chaque minute (statuts « en retard », salutations…). */
export function useMaintenant(intervalleMs = 60_000): Date {
  const [d, setD] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setD(new Date()), intervalleMs);
    return () => clearInterval(t);
  }, [intervalleMs]);
  return d;
}
