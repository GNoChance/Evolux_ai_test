import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type PlateformeInstall = 'natif' | 'ios-safari' | 'ios-autre' | 'aucune';

const CLE_MASQUAGE = 'evolux.installation.masqueeJusqua';
const SEPT_JOURS = 7 * 24 * 3_600_000;

export interface InfosNavigateur {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  standalone: boolean;
}

/** iPhone, iPod, iPad — y compris iPadOS qui se présente comme « MacIntel » tactile. */
export function estIOS(n: Pick<InfosNavigateur, 'userAgent' | 'platform' | 'maxTouchPoints'>): boolean {
  return /iPad|iPhone|iPod/.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1);
}

/** Chrome, Firefox, Edge, Opera… sur iOS : même moteur, mais pas le même menu Partager. */
export function estSafariIOS(userAgent: string): boolean {
  return !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|YaBrowser|DuckDuckGo/.test(userAgent);
}

export function plateformeIOS(n: InfosNavigateur): PlateformeInstall {
  if (n.standalone || !estIOS(n)) return 'aucune';
  return estSafariIOS(n.userAgent) ? 'ios-safari' : 'ios-autre';
}

function lireNavigateur(): InfosNavigateur {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    platform: nav.platform,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
  };
}

function masqueeActuellement(): boolean {
  try {
    const v = Number(localStorage.getItem(CLE_MASQUAGE));
    return Number.isFinite(v) && v > Date.now();
  } catch {
    return false;
  }
}

export function usePWAInstall() {
  const [evenement, setEvenement] = useState<BeforeInstallPromptEvent | null>(null);
  const [installee, setInstallee] = useState(() => lireNavigateur().standalone);
  const [masquee, setMasquee] = useState(masqueeActuellement);
  const [plateforme, setPlateforme] = useState<PlateformeInstall>(() => plateformeIOS(lireNavigateur()));

  useEffect(() => {
    const avant = (e: Event) => {
      e.preventDefault(); // on garde l'événement pour l'installation en un clic
      setEvenement(e as BeforeInstallPromptEvent);
      setPlateforme('natif');
    };
    const apres = () => {
      setInstallee(true);
      setEvenement(null);
    };
    window.addEventListener('beforeinstallprompt', avant);
    window.addEventListener('appinstalled', apres);
    return () => {
      window.removeEventListener('beforeinstallprompt', avant);
      window.removeEventListener('appinstalled', apres);
    };
  }, []);

  const installer = useCallback(async () => {
    if (!evenement) return false;
    await evenement.prompt();
    const { outcome } = await evenement.userChoice;
    setEvenement(null);
    if (outcome === 'accepted') setInstallee(true);
    return outcome === 'accepted';
  }, [evenement]);

  const masquer = useCallback(() => {
    try {
      localStorage.setItem(CLE_MASQUAGE, String(Date.now() + SEPT_JOURS));
    } catch {
      /* stockage indisponible : on masque pour la session seulement */
    }
    setMasquee(true);
  }, []);

  const peutInstallerEnUnClic = plateforme === 'natif' && evenement !== null;
  const visible = !installee && !masquee && (peutInstallerEnUnClic || plateforme === 'ios-safari' || plateforme === 'ios-autre');

  return { visible, plateforme, peutInstallerEnUnClic, installee, installer, masquer };
}
