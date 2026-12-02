import type { StatutLigne } from '@/data/schemas';
import type { TonBadge } from '@/design/ui';

export const LIBELLE_STATUT: Record<StatutLigne, string> = {
  brouillon: 'Brouillon',
  envoyee: 'Envoyée',
  'en-preparation': 'En préparation',
  prete: 'Prête',
  servie: 'Servie',
  annulee: 'Annulée',
};

export const TON_STATUT: Record<StatutLigne, TonBadge> = {
  brouillon: 'neutre',
  envoyee: 'afaire',
  'en-preparation': 'marque',
  prete: 'conforme',
  servie: 'neutre',
  annulee: 'alerte',
};

/** Minutes écoulées depuis un horodatage ISO. */
export const minutesDepuis = (iso: string, maintenant: Date) => Math.max(0, Math.floor((maintenant.getTime() - new Date(iso).getTime()) / 60_000));

/** Au-delà, un ticket passe en alerte à l'écran de production. */
export const RETARD_TICKET_MIN = 10;
