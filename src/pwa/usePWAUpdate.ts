import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const UNE_HEURE = 60 * 60 * 1000;

/** Surveille les nouvelles versions : toutes les heures et à chaque retour au premier plan. */
export function usePWAUpdate() {
  const enregistrement = useRef<ServiceWorkerRegistration | undefined>(undefined);

  const {
    needRefresh: [majPrete, setMajPrete],
    offlineReady: [horsLignePret, setHorsLignePret],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, r) {
      enregistrement.current = r;
    },
  });

  useEffect(() => {
    const verifier = () => {
      const r = enregistrement.current;
      if (!r || r.installing || !navigator.onLine) return;
      r.update().catch(() => undefined);
    };
    const minuterie = setInterval(verifier, UNE_HEURE);
    const visibilite = () => document.visibilityState === 'visible' && verifier();
    document.addEventListener('visibilitychange', visibilite);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', visibilite);
    };
  }, []);

  return {
    majPrete,
    horsLignePret,
    actualiser: () => updateServiceWorker(true),
    ignorer: () => {
      setMajPrete(false);
      setHorsLignePret(false);
    },
  };
}
