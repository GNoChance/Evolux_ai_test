/**
 * Plan de table (règles pures, testées dans plan.test.ts et lot1.test.ts).
 * Une réservation posée sur une ou plusieurs tables les occupe DUREE_TABLE_MIN minutes à partir de son heure.
 * Pas de placement automatique : l'équipe choisit, l'app montre ce qui est libre et ce qui se chevauche.
 */
import { REGLES } from './reservations';
import type { Heure, Jour, Reservation, TableSalle } from './schemas';

export const DUREE_TABLE_MIN = REGLES.dureeTableMinutes; // 1 h 45

const enMinutes = (h: Heure) => {
  const [hh, mm] = h.split(':').map(Number) as [number, number];
  return hh * 60 + mm;
};
/** Statuts qui retiennent une table (comme le logiciel Evolux-AI) ; terminée, absente et annulée la libèrent. */
export const occupante = (r: Reservation) => r.statut === 'confirmee' || r.statut === 'arrivee' || r.statut === 'installee';
const seChevauchent = (a: Reservation, b: Reservation) => a.jour === b.jour && Math.abs(enMinutes(a.heure) - enMinutes(b.heure)) < DUREE_TABLE_MIN;
const parNumero = (a: TableSalle, b: TableSalle) => a.places - b.places || a.nom.localeCompare(b.nom, 'fr', { numeric: true });
const sur = (r: Reservation, tableId: string) => !!r.tableIds?.includes(tableId);

/** La réservation tient-elle ses tables à cette heure-là ? */
export function occupe(r: Reservation, heure: Heure): boolean {
  const debut = enMinutes(r.heure);
  const h = enMinutes(heure);
  return h >= debut && h < debut + DUREE_TABLE_MIN;
}

export type EtatTable = { etat: 'libre' | 'reservee' | 'conflit'; reservations: Reservation[] };

/** Qui est à cette table, ce jour-là, à cette heure-là. */
export function etatTable(t: TableSalle, reservations: Reservation[], jour: Jour, heure: Heure): EtatTable {
  const la = reservations.filter((r) => sur(r, t.id) && r.jour === jour && occupante(r) && occupe(r, heure)).sort((a, b) => a.heure.localeCompare(b.heure));
  return { etat: la.length === 0 ? 'libre' : la.length === 1 ? 'reservee' : 'conflit', reservations: la };
}

const libre = (t: TableSalle, r: Reservation, reservations: Reservation[]) => !reservations.some((x) => x.id !== r.id && sur(x, t.id) && occupante(x) && seChevauchent(x, r));

/** Tables libres sur toute la durée de la réservation, assez grandes à elles seules ; les plus petites d'abord. */
export function tablesPour(r: Reservation, tables: TableSalle[], reservations: Reservation[]): TableSalle[] {
  return tables.filter((t) => t.places >= r.personnes && libre(t, r, reservations)).sort(parNumero);
}

/** Toutes les tables libres sur la durée, quelle que soit leur taille (pour en réunir plusieurs). */
export function tablesLibresPour(r: Reservation, tables: TableSalle[], reservations: Reservation[]): TableSalle[] {
  return tables.filter((t) => libre(t, r, reservations)).sort(parNumero);
}

export const capacite = (tableIds: string[], tables: TableSalle[]) => tableIds.reduce((s, id) => s + (tables.find((t) => t.id === id)?.places ?? 0), 0);

/** Identifiants des réservations qui en chevauchent une autre sur une même table. */
export function conflitsDuJour(reservations: Reservation[]): Set<string> {
  const placees = reservations.filter((r) => r.tableIds?.length && occupante(r));
  const ids = new Set<string>();
  for (const a of placees)
    for (const b of placees) if (a.id < b.id && seChevauchent(a, b) && a.tableIds!.some((t) => b.tableIds!.includes(t))) ids.add(a.id).add(b.id);
  return ids;
}

export const ERREURS_PLAN = {
  inconnue: 'Cette table n’existe pas.',
  tropPetite: 'Cette table est trop petite pour cette réservation.',
  prise: 'Cette table est déjà prise à cette heure.',
  introuvable: 'Réservation introuvable.',
  capacite: (places: number, personnes: number) => `Les tables choisies n’ont que ${places} places pour ${personnes} personnes.`,
} as const;
