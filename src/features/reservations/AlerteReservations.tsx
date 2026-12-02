/** Ticket « Nouvelle réservation » quand le module en ligne (autre onglet, iframe du site du resto) en crée une. */
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { surNouvelleReservation } from '@/data/services';
import { bip, sonActive } from '@/pwa/son';
import { useRetours } from '@/pwa/Ticket';
import { jourCourt } from './champs';

export function AlerteReservations() {
  const { notifier, retirer } = useRetours();
  const navigate = useNavigate();
  useEffect(
    () =>
      surNouvelleReservation((r) => {
        if (sonActive()) bip();
        const id = notifier({
          type: 'nouveau',
          titre: 'Nouvelle réservation',
          texte: `${r.nom}, ${r.personnes} pers. · ${jourCourt(r.jour)} · ${r.heure}`,
          action: {
            label: 'Voir',
            onClick: () => {
              retirer(id);
              navigate(`/reservations?jour=${r.jour}&service=${r.service}`);
            },
          },
        });
      }),
    [notifier, retirer, navigate],
  );
  return null;
}
