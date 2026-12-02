/**
 * Plan de table (règles pures, testées dans plan.test.ts).
 * Une réservation posée sur une table l'occupe DUREE_TABLE_MIN minutes à partir de son heure.
 * Pas de placement automatique : l'équipe choisit, l'app montre ce qui est libre et ce qui se chevauche.
 */
import type { Heure, Jour, Reservation, TableSalle } from './schemas';

export const DUREE_TABLE_MIN = 105; // 1 h 45

const enMinutes = (h: Heure) => {
  const [hh, mm] = h.split(':').map(Number) as [number, number];
  return hh * 60 + mm;
};
/** Annulées et no-shows ne retiennent plus la table. */
const active = (r: Reservation) => r.statut === 'confirmee' || r.statut === 'venue';
const seChevauchent = (a: Reservation, b: Reservation) => a.jour === b.jour && Math.abs(enMinutes(a.heure) - enMinutes(b.heure)) < DUREE_TABLE_MIN;
const parNumero = (a: TableSalle, b: TableSalle) => a.places - b.places || a.nom.localeCompare(b.nom, 'fr', { numeric: true });

/** La réservation tient-elle sa table à cette heure-là ? */
export function occupe(r: Reservation, heure: Heure): boolean {
  const debut = enMinutes(r.heure);
  const h = enMinutes(heure);
  return h >= debut && h < debut + DUREE_TABLE_MIN;
}

export type EtatTable = { etat: 'libre' | 'reservee' | 'conflit'; reservations: Reservation[] };

/** Qui est à cette table, ce jour-là, à cette heure-là. */
export function etatTable(t: TableSalle, reservations: Reservation[], jour: Jour, heure: Heure): EtatTable {
  const la = reservations.filter((r) => r.tableId === t.id && r.jour === jour && active(r) && occupe(r, heure)).sort((a, b) => a.heure.localeCompare(b.heure));
  return { etat: la.length === 0 ? 'libre' : la.length === 1 ? 'reservee' : 'conflit', reservations: la };
}

/** Tables où poser cette réservation : assez grandes, libres sur toute sa durée ; les plus petites d'abord. */
export function tablesPour(r: Reservation, tables: TableSalle[], reservations: Reservation[]): TableSalle[] {
  return tables
    .filter((t) => t.places >= r.personnes)
    .filter((t) => !reservations.some((x) => x.id !== r.id && x.tableId === t.id && active(x) && seChevauchent(x, r)))
    .sort(parNumero);
}

/** Identifiants des réservations qui en chevauchent une autre sur la même table. */
export function conflitsDuJour(reservations: Reservation[]): Set<string> {
  const placees = reservations.filter((r) => r.tableId && active(r));
  const ids = new Set<string>();
  for (const a of placees) for (const b of placees) if (a.id < b.id && a.tableId === b.tableId && seChevauchent(a, b)) ids.add(a.id).add(b.id);
  return ids;
}

export const ERREURS_PLAN = {
  inconnue: 'Cette table n’existe pas.',
  tropPetite: 'Cette table est trop petite pour cette réservation.',
  prise: 'Cette table est déjà prise à cette heure.',
  introuvable: 'Réservation introuvable.',
} as const;
