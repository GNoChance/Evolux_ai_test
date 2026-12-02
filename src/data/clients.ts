/**
 * Fiches clients reconstituées à partir des réservations (règles pures, testées dans clients.test.ts).
 * Un client = toutes les réservations d'un même téléphone normalisé. Rien n'est recopié :
 * l'historique est toujours celui des réservations. Seules les notes de l'équipe sont stockées à part.
 */
import { jourDe } from './rules';
import type { Reservation } from './schemas';

export interface FicheClient {
  telephone: string;
  /** Nom de la réservation la plus récente. */
  nom: string;
  /** E-mail de la réservation la plus récente qui en a un. */
  email?: string;
  /** Dernier choix donné avec un e-mail : présent seulement s'il était « oui ». */
  consentementLe?: string;
  visites: number;
  noShows: number;
  prochaine?: Reservation;
  /** Plus récentes d'abord. */
  reservations: Reservation[];
  /** Allergies, préférences : écrites par l'équipe. */
  notes?: string;
}

export type NotesClients = Record<string, string>;
export type StatsClient = { visites: number; noShows: number };

const plusRecenteCreee = (a: Reservation, b: Reservation) => b.creeeLe.localeCompare(a.creeeLe);
const plusRecenteDate = (a: Reservation, b: Reservation) => b.jour.localeCompare(a.jour) || b.heure.localeCompare(a.heure);

function parTelephone(reservations: Reservation[]) {
  const groupes = new Map<string, Reservation[]>();
  for (const r of reservations) {
    if (!r.telephone) continue; // réservation anonymisée
    const g = groupes.get(r.telephone);
    if (g) g.push(r);
    else groupes.set(r.telephone, [r]);
  }
  return groupes;
}

export function fichesClients(reservations: Reservation[], notes: NotesClients, maintenant: Date): FicheClient[] {
  const auj = jourDe(maintenant);
  const fiches: FicheClient[] = [];
  for (const [telephone, rs] of parTelephone(reservations)) {
    const parCreation = [...rs].sort(plusRecenteCreee);
    const avecEmail = parCreation.find((r) => r.email);
    const prochaine = rs
      .filter((r) => r.statut === 'confirmee' && r.jour >= auj)
      .sort((a, b) => a.jour.localeCompare(b.jour) || a.heure.localeCompare(b.heure))[0];
    fiches.push({
      telephone,
      nom: parCreation[0]!.nom,
      ...(avecEmail ? { email: avecEmail.email } : {}),
      ...(avecEmail?.consentementLe ? { consentementLe: avecEmail.consentementLe } : {}),
      visites: rs.filter((r) => r.statut === 'venue').length,
      noShows: rs.filter((r) => r.statut === 'no-show').length,
      ...(prochaine ? { prochaine } : {}),
      reservations: [...rs].sort(plusRecenteDate),
      ...(notes[telephone] ? { notes: notes[telephone] } : {}),
    });
  }
  return fiches.sort((a, b) => plusRecenteDate(a.reservations[0]!, b.reservations[0]!));
}

/** Visites et no-shows par téléphone : de quoi afficher « 4e visite » sur une carte sans tout charger. */
export function statsClients(reservations: Reservation[]): Record<string, StatsClient> {
  const s: Record<string, StatsClient> = {};
  for (const [telephone, rs] of parTelephone(reservations)) {
    s[telephone] = { visites: rs.filter((r) => r.statut === 'venue').length, noShows: rs.filter((r) => r.statut === 'no-show').length };
  }
  return s;
}

/** Cellule CSV : formules neutralisées (Excel), guillemets doublés, entourée si besoin. */
function cellule(v: string) {
  const sur = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\r\n]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
}

/** Contacts qui ont accepté les nouvelles, pour un outil d'e-mailing (séparateur « ; », lisible par Excel en français). */
export function csvContacts(fiches: FicheClient[]): string {
  const lignes = fiches
    .filter((f) => f.email && f.consentementLe)
    .map((f) => [f.nom, f.email!, f.telephone, f.consentementLe!.slice(0, 10)].map(cellule).join(';'));
  return ['nom;email;telephone;consentement_le', ...lignes].join('\r\n');
}

export const CLIENT_SUPPRIME = 'Client supprimé';
export const ERREUR_CLIENT_A_VENIR = 'Ce client a une réservation à venir : annule-la avant de supprimer sa fiche.';
