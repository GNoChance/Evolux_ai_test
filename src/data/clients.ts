/**
 * Fiches clients reconstituées à partir des réservations (règles pures, testées dans clients.test.ts).
 * Un client = toutes les réservations d'un même téléphone normalisé. Rien n'est recopié :
 * l'historique est toujours celui des réservations. Seules les notes de l'équipe sont stockées à part.
 */
import { normaliserTelephone } from './reservations';
import { jourDe } from './rules';
import type { Reservation } from './schemas';

export interface FicheClient {
  telephone: string;
  /** Nom de la réservation la plus récente. */
  nom: string;
  /** E-mail de la réservation la plus récente qui en a un. */
  email?: string;
  /**
   * Dernier accord donné avec un e-mail, sauf s'il a été retiré depuis (bouton de la fiche).
   * Une réservation suivante sans case cochée ne retire rien : l'équipe peut simplement ne pas l'avoir cochée.
   */
  consentementLe?: string;
  /** Date du dernier retrait explicite de l'accord. */
  retraitLe?: string;
  /** Nom de la réservation qui porte l'e-mail (pour l'export : la personne qui a donné son adresse). */
  nomContact?: string;
  visites: number;
  noShows: number;
  prochaine?: Reservation;
  /** Plus récentes d'abord. */
  reservations: Reservation[];
  /** Allergies, préférences : écrites par l'équipe. */
  notes?: string;
}

/** Ce que l'équipe a enregistré sur un client, par téléphone normalisé. */
export type ExtrasClients = Record<string, { notes?: string; retraitLe?: string }>;
export type StatsClient = { visites: number; noShows: number };

/** Une visite = le client est venu (arrivé, installé ou terminé). */
const estVenu = (r: Reservation) => r.statut === 'arrivee' || r.statut === 'installee' || r.statut === 'terminee';
const plusRecenteCreee = (a: Reservation, b: Reservation) => b.creeeLe.localeCompare(a.creeeLe);
const plusRecenteDate = (a: Reservation, b: Reservation) => b.jour.localeCompare(a.jour) || b.heure.localeCompare(a.heure);

function parTelephone(reservations: Reservation[]) {
  const groupes = new Map<string, Reservation[]>();
  for (const r of reservations) {
    if (!r.telephone) continue; // réservation anonymisée
    const tel = normaliserTelephone(r.telephone); // anciennes réservations en +33 comprises
    const g = groupes.get(tel);
    if (g) g.push(r);
    else groupes.set(tel, [r]);
  }
  return groupes;
}

export function fichesClients(reservations: Reservation[], extras: ExtrasClients, maintenant: Date): FicheClient[] {
  const auj = jourDe(maintenant);
  const fiches: FicheClient[] = [];
  for (const [telephone, rs] of parTelephone(reservations)) {
    const parCreation = [...rs].sort(plusRecenteCreee);
    const avecEmail = parCreation.find((r) => r.email);
    const accord = rs
      .filter((r) => r.email && r.consentementLe)
      .map((r) => r.consentementLe!)
      .sort()
      .at(-1);
    const { notes, retraitLe } = extras[telephone] ?? {};
    const consentementLe = accord && (!retraitLe || accord > retraitLe) ? accord : undefined;
    const prochaine = rs
      .filter((r) => r.statut === 'confirmee' && r.jour >= auj)
      .sort((a, b) => a.jour.localeCompare(b.jour) || a.heure.localeCompare(b.heure))[0];
    fiches.push({
      telephone,
      nom: parCreation[0]!.nom,
      ...(avecEmail ? { email: avecEmail.email } : {}),
      ...(avecEmail ? { nomContact: avecEmail.nom } : {}),
      ...(consentementLe ? { consentementLe } : {}),
      ...(retraitLe ? { retraitLe } : {}),
      visites: rs.filter((r) => estVenu(r)).length,
      noShows: rs.filter((r) => r.statut === 'absente').length,
      ...(prochaine ? { prochaine } : {}),
      reservations: [...rs].sort(plusRecenteDate),
      ...(notes ? { notes } : {}),
    });
  }
  return fiches.sort((a, b) => plusRecenteDate(a.reservations[0]!, b.reservations[0]!));
}

/** Visites et no-shows par téléphone : de quoi afficher « 4e visite » sur une carte sans tout charger. */
export function statsClients(reservations: Reservation[]): Record<string, StatsClient> {
  const s: Record<string, StatsClient> = {};
  for (const [telephone, rs] of parTelephone(reservations)) {
    s[telephone] = { visites: rs.filter((r) => estVenu(r)).length, noShows: rs.filter((r) => r.statut === 'absente').length };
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
  // Regroupé par e-mail : une adresse n'apparaît qu'une fois, et un retrait donné depuis n'importe quel
  // numéro qui partage cette adresse l'emporte sur un accord plus ancien.
  const parEmail = new Map<string, { fiche: FicheClient; accord: string; retrait: string }>();
  for (const f of fiches) {
    if (!f.email) continue;
    const e = parEmail.get(f.email) ?? { fiche: f, accord: '', retrait: '' };
    if ((f.consentementLe ?? '') > e.accord) Object.assign(e, { fiche: f, accord: f.consentementLe });
    if ((f.retraitLe ?? '') > e.retrait) e.retrait = f.retraitLe!;
    parEmail.set(f.email, e);
  }
  const lignes = [...parEmail.entries()]
    .filter(([, e]) => e.accord && e.accord > e.retrait)
    .map(([email, e]) => [e.fiche.nomContact ?? e.fiche.nom, email, e.fiche.telephone, e.accord.slice(0, 10)].map(cellule).join(';'));
  return ['nom;email;telephone;consentement_le', ...lignes].join('\r\n');
}

export const CLIENT_SUPPRIME = 'Client supprimé';
export const ERREUR_CLIENT_A_VENIR = 'Ce client a une réservation à venir : annule-la avant de supprimer sa fiche.';
