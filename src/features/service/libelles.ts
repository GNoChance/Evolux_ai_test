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

/** Liseré gauche d'une ligne selon son statut : orange à lancer, prune en cours, olive prête. */
export const LISERE_STATUT: Record<StatutLigne, string> = {
  brouillon: 'border-l-line-strong',
  envoyee: 'border-l-orange',
  'en-preparation': 'border-l-prune',
  prete: 'border-l-olive',
  servie: 'border-l-line',
  annulee: 'border-l-brique',
};

/** Couleur du bref éclat affiché quand une ligne change de statut (variable CSS --flash). */
export const FLASH_STATUT: Record<StatutLigne, string> = {
  brouillon: 'var(--color-creme)',
  envoyee: 'var(--color-orange-soft)',
  'en-preparation': 'var(--color-prune-soft)',
  prete: 'var(--color-olive-soft)',
  servie: 'var(--color-creme)',
  annulee: 'var(--color-brique-soft)',
};

/** Minutes écoulées depuis un horodatage ISO. */
export const minutesDepuis = (iso: string, maintenant: Date) => Math.max(0, Math.floor((maintenant.getTime() - new Date(iso).getTime()) / 60_000));

/** Au-delà, un ticket passe en alerte à l'écran de production. */
export const RETARD_TICKET_MIN = 10;
