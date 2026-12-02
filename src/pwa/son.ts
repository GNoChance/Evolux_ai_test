/**
 * Son des nouvelles réservations (comme le logiciel Evolux-AI : deux notes, 880 Hz puis 1175 Hz).
 * Réglage mémorisé sur l'appareil ; les navigateurs n'autorisent le son qu'après un premier geste de l'utilisateur.
 */
import { useSyncExternalStore } from 'react';

const CLE = 'evolux.son';
const abonnes = new Set<() => void>();
let contexte: AudioContext | null = null;

export const sonActive = () => {
  try {
    return localStorage.getItem(CLE) === '1';
  } catch {
    return false;
  }
};

export function activerSon(oui: boolean) {
  try {
    localStorage.setItem(CLE, oui ? '1' : '0');
  } catch {
    /* stockage indisponible : le réglage ne survivra pas au rechargement */
  }
  if (oui) bip(); // le geste qui active le son débloque l'audio et le fait entendre
  abonnes.forEach((f) => f());
}

export function useSonActive(): boolean {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    sonActive,
    () => false,
  );
}

export function bip() {
  try {
    contexte ??= new AudioContext();
    const t = contexte.currentTime;
    for (const [i, frequence] of [880, 1175].entries()) {
      const osc = contexte.createOscillator();
      const gain = contexte.createGain();
      osc.frequency.value = frequence;
      gain.gain.setValueAtTime(0.0001, t + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.25, t + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
      osc.connect(gain).connect(contexte.destination);
      osc.start(t + i * 0.18);
      osc.stop(t + i * 0.18 + 0.17);
    }
  } catch {
    /* pas d'audio sur cet appareil : la notification à l'écran suffit */
  }
}
