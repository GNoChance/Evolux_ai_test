import { useEffect, useState } from 'react';
import { surBaseBloquee } from '@/data/db';
import { PileTickets, Ticket, useRetours } from './Ticket';
import { usePWAInstall } from './usePWAInstall';
import { usePWAUpdate } from './usePWAUpdate';

function useEnLigne() {
  const [enLigne, setEnLigne] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setEnLigne(true);
    const off = () => setEnLigne(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return enLigne;
}

/** Toutes les notifications de l'appli, au format « bon de commande ». */
export function Notifications() {
  const install = usePWAInstall();
  const maj = usePWAUpdate();
  const enLigne = useEnLigne();
  const [horsLigneVu, setHorsLigneVu] = useState(false);
  const { retours, retirer } = useRetours();
  const [baseBloquee, setBaseBloquee] = useState(false);

  useEffect(() => {
    if (enLigne) setHorsLigneVu(false);
  }, [enLigne]);
  useEffect(() => surBaseBloquee(() => setBaseBloquee(true)), []);

  return (
    <PileTickets>
      {baseBloquee && (
        <Ticket
          type="alerte"
          titre="Mise à jour bloquée"
          texte="Ferme les autres onglets Evolux puis recharge cette page."
          action={{ label: 'Recharger', onClick: () => location.reload() }}
          onFermer={() => setBaseBloquee(false)}
        />
      )}

      {!enLigne && !horsLigneVu && (
        <Ticket
          type="alerte"
          titre="Pas de réseau"
          texte="Tu peux continuer : tes saisies sont gardées sur cet appareil."
          conseil="On synchronisera au retour du Wi-Fi"
          onFermer={() => setHorsLigneVu(true)}
        />
      )}

      {maj.majPrete && (
        <Ticket
          type="mise-a-jour"
          titre="Nouvelle version prête"
          texte="Une mise à jour d'Evolux est disponible."
          conseil="Prend 2 secondes"
          action={{ label: 'Actualiser', onClick: () => void maj.actualiser() }}
          onFermer={maj.ignorer}
        />
      )}

      {install.visible && install.plateforme === 'natif' && (
        <Ticket
          type="installer"
          titre="Installer Evolux"
          texte="Sur l'écran d'accueil, l'appli s'ouvre en plein écran, même sans réseau."
          action={{ label: 'Installer', onClick: () => void install.installer() }}
          onFermer={install.masquer}
        />
      )}
      {install.visible && install.plateforme === 'ios-safari' && (
        <Ticket
          type="installer"
          titre="Installer Evolux"
          texte={
            <ol className="mt-1 list-inside list-decimal space-y-0.5">
              <li>Touche <strong>Partager</strong> en bas de Safari</li>
              <li>Choisis <strong>Sur l'écran d'accueil</strong></li>
            </ol>
          }
          conseil="Partager › Sur l'écran d'accueil"
          onFermer={install.masquer}
        />
      )}
      {install.visible && install.plateforme === 'ios-autre' && (
        <Ticket
          type="installer"
          titre="Installer Evolux"
          texte="Ouvre le menu Partager de ton navigateur, puis « Sur l'écran d'accueil ». S'il n'y est pas, ouvre cette page dans Safari."
          conseil="Le plus simple : passer par Safari"
          onFermer={install.masquer}
        />
      )}

      {retours.map(({ id, ...r }) => (
        <Ticket key={id} {...r} onFermer={() => retirer(id)} />
      ))}
    </PileTickets>
  );
}
