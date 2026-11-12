/** Règles métier pures : aucune dépendance au stockage, testées dans rules.test.ts. */
import type { Creneau, Heure, Jour, PointControle, Pointage, Produit, Releve } from './schemas';

const pad = (n: number) => String(n).padStart(2, '0');

export function jourDe(d: Date): Jour {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function ajouterJours(jour: Jour, n: number): Jour {
  const [y, m, d] = jour.split('-').map(Number) as [number, number, number];
  return jourDe(new Date(y, m - 1, d + n));
}

export function dateDe(jour: Jour, heure: Heure = '00:00'): Date {
  const [y, m, d] = jour.split('-').map(Number) as [number, number, number];
  const [h, min] = heure.split(':').map(Number) as [number, number];
  return new Date(y, m - 1, d, h, min);
}

export function lundiDe(jour: Jour): Jour {
  const d = dateDe(jour);
  const decalage = (d.getDay() + 6) % 7;
  return ajouterJours(jour, -decalage);
}

// ─── Stock ───
export type NiveauStock = 'rupture' | 'bas' | 'ok';

export function niveauStock(p: Pick<Produit, 'quantite' | 'seuil'>): NiveauStock {
  if (p.quantite <= 0) return 'rupture';
  if (p.quantite < p.seuil) return 'bas';
  return 'ok';
}

/** Remplissage visuel : 100 % = deux fois le seuil. */
export function remplissage(p: Pick<Produit, 'quantite' | 'seuil'>): number {
  if (p.seuil <= 0) return 1;
  return Math.max(0, Math.min(1, p.quantite / (p.seuil * 2)));
}

export function joursAvantDlc(p: Pick<Produit, 'dlc'>, aujourdhui: Jour): number | null {
  if (!p.dlc) return null;
  return Math.round((dateDe(p.dlc).getTime() - dateDe(aujourdhui).getTime()) / 86_400_000);
}

// ─── Planning ───
export type StatutPresence = 'a-venir' | 'en-retard' | 'en-poste' | 'parti' | 'absent';

/** Tolérance avant de passer « en retard ». */
export const TOLERANCE_RETARD_MIN = 5;

export function statutPresence(c: Creneau, pointage: Pointage | undefined, maintenant: Date): StatutPresence {
  if (pointage?.depart) return 'parti';
  if (pointage) return 'en-poste';
  const debut = dateDe(c.jour, c.debut).getTime();
  const fin = dateDe(c.jour, c.fin).getTime();
  const t = maintenant.getTime();
  if (t > fin) return 'absent';
  if (t > debut + TOLERANCE_RETARD_MIN * 60_000) return 'en-retard';
  return 'a-venir';
}

export function dureeMinutes(debut: Heure, fin: Heure): number {
  const [h1, m1] = debut.split(':').map(Number) as [number, number];
  const [h2, m2] = fin.split(':').map(Number) as [number, number];
  let d = h2 * 60 + m2 - (h1 * 60 + m1);
  if (d < 0) d += 24 * 60;
  return d;
}

export function formatDuree(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${pad(m)}` : `${h} h`;
}

// ─── HACCP ───
export type EtatControle = 'a-faire' | 'conforme' | 'non-conforme';

export function etatControle(point: PointControle, releve: Releve | undefined): EtatControle {
  if (!releve || !releve.fait) return 'a-faire';
  if (point.type === 'tache') return 'conforme';
  if (releve.valeur === undefined) return 'a-faire';
  if (point.min !== undefined && releve.valeur < point.min) return 'non-conforme';
  if (point.max !== undefined && releve.valeur > point.max) return 'non-conforme';
  return 'conforme';
}

/** On peut saisir aujourd'hui et les jours passés, jamais le futur. */
export function jourSaisissable(jour: Jour, aujourdhui: Jour): boolean {
  return jour <= aujourdhui;
}

// ─── Format ───
export const euros = (n: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

export const nombre = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n);

export function salutation(d: Date): string {
  const h = d.getHours();
  if (h < 5 || h >= 18) return 'Bonsoir';
  return 'Bonjour';
}

export function moment(d: Date): string {
  const h = d.getHours();
  if (h < 11) return 'Ouverture';
  if (h < 15) return 'Service du midi';
  if (h < 18) return 'Après-midi';
  return 'Service du soir';
}

export function jourLong(jour: Jour): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(dateDe(jour));
}

export function heureDe(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Prix unitaire : centimes visibles (0,32 €). */
export const prix = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
