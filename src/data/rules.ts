/** Règles métier pures : aucune dépendance au stockage, testées dans rules.test.ts. */
import type { Article, Creneau, Heure, IngredientRecette, Jour, LigneCommande, PointControle, Pointage, Produit, Releve, StatutLigne, VenteJour, Vague } from './schemas';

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

// ─── Chiffres ───
export type Periode = 'jour' | 'semaine' | 'mois';

export interface Bornes {
  debut: Jour;
  fin: Jour;
  /** Dernier jour pris en compte (aujourd'hui si la période est en cours). */
  aDate: Jour;
  /** Même nombre de jours sur la période précédente, pour une comparaison juste. */
  precedente: { debut: Jour; fin: Jour };
}

function finDeMois(jour: Jour): Jour {
  const d = dateDe(jour);
  return jourDe(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function bornesPeriode(periode: Periode, reference: Jour, aujourdhui: Jour): Bornes {
  let debut: Jour;
  let fin: Jour;
  let debutPrec: Jour;
  if (periode === 'jour') {
    debut = fin = reference;
    debutPrec = ajouterJours(reference, -7); // même jour la semaine d'avant
  } else if (periode === 'semaine') {
    debut = lundiDe(reference);
    fin = ajouterJours(debut, 6);
    debutPrec = ajouterJours(debut, -7);
  } else {
    const d = dateDe(reference);
    debut = jourDe(new Date(d.getFullYear(), d.getMonth(), 1));
    fin = finDeMois(debut);
    debutPrec = jourDe(new Date(d.getFullYear(), d.getMonth() - 1, 1));
  }
  const aDate = fin > aujourdhui ? (debut > aujourdhui ? debut : aujourdhui) : fin;
  const ecoules = Math.round((dateDe(aDate).getTime() - dateDe(debut).getTime()) / 86_400_000);
  const finPrecMax = periode === 'mois' ? finDeMois(debutPrec) : ajouterJours(debutPrec, periode === 'jour' ? 0 : 6);
  const finPrec = ajouterJours(debutPrec, ecoules) > finPrecMax ? finPrecMax : ajouterJours(debutPrec, ecoules);
  return { debut, fin, aDate, precedente: { debut: debutPrec, fin: finPrec } };
}

export function decalerPeriode(periode: Periode, reference: Jour, sens: 1 | -1): Jour {
  if (periode === 'jour') return ajouterJours(reference, sens);
  if (periode === 'semaine') return ajouterJours(reference, 7 * sens);
  const d = dateDe(reference);
  return jourDe(new Date(d.getFullYear(), d.getMonth() + sens, 1));
}

export interface Synthese {
  ca: number;
  midi: number;
  soir: number;
  objectif: number;
  couverts: number;
  couvertsMidi: number;
  couvertsSoir: number;
  /** null quand il n'y a aucun couvert. */
  ticketMoyen: number | null;
}

export function synthese(ventes: Array<Pick<VenteJour, 'montant' | 'objectif' | 'midi' | 'soir' | 'couvertsMidi' | 'couvertsSoir'>>): Synthese {
  const s = { ca: 0, midi: 0, soir: 0, objectif: 0, couvertsMidi: 0, couvertsSoir: 0 };
  for (const v of ventes) {
    s.ca += v.montant;
    s.midi += v.midi ?? 0;
    s.soir += v.soir ?? 0;
    s.objectif += v.objectif;
    s.couvertsMidi += v.couvertsMidi ?? 0;
    s.couvertsSoir += v.couvertsSoir ?? 0;
  }
  const couverts = s.couvertsMidi + s.couvertsSoir;
  return { ...s, couverts, ticketMoyen: couverts ? s.ca / couverts : null };
}

/** Évolution relative (0,12 = +12 %). null si la base est nulle. */
export function evolution(actuel: number, precedent: number): number | null {
  return precedent ? (actuel - precedent) / precedent : null;
}

export function pourcent(r: number): string {
  const n = Math.round(Math.abs(r) * 100);
  return `${n === 0 ? '' : r > 0 ? '+' : '−'}${n} %`;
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

// ─── Prise de commande ───

/** Vague d'envoi proposée par défaut selon la catégorie de la carte. */
export function vagueParDefaut(categorie: string): Vague {
  const c = categorie.toLocaleLowerCase('fr');
  if (c.startsWith('entr')) return 'entree';
  if (c.startsWith('dess')) return 'dessert';
  if (c.startsWith('bois')) return 'boisson';
  return 'plat';
}

const arrondi3 = (n: number) => Math.round(n * 1000) / 1000;

/** Nombre de portions faisables avec le stock (Infinity si la recette est vide). */
export function portionsPossibles(recette: IngredientRecette[], produits: Array<Pick<Produit, 'id' | 'quantite'>>): number {
  let min = Infinity;
  for (const ing of recette) {
    if (ing.quantite <= 0) continue;
    const p = produits.find((x) => x.id === ing.produitId);
    const n = p ? Math.floor(arrondi3(p.quantite / ing.quantite) + 1e-9) : 0;
    min = Math.min(min, n);
  }
  return min;
}

export type EtatDisponibilite = 'ok' | 'peu' | 'epuise';
/** Au-delà de ce nombre de portions, on ne prévient pas le serveur. */
export const SEUIL_PLUS_QUE = 3;

export function disponibilite(
  article: Pick<Article, 'recette'>,
  produits: Array<Pick<Produit, 'id' | 'quantite'>>,
): { etat: EtatDisponibilite; portions: number } {
  const portions = portionsPossibles(article.recette, produits);
  if (portions < 1) return { etat: 'epuise', portions: 0 };
  if (portions <= SEUIL_PLUS_QUE) return { etat: 'peu', portions };
  return { etat: 'ok', portions };
}

/** Ce qu'une ligne consomme en stock : recette × quantité. */
export function consommationLigne(recette: IngredientRecette[], quantite: number): IngredientRecette[] {
  return recette.map((i) => ({ produitId: i.produitId, quantite: arrondi3(i.quantite * quantite) }));
}

/** Suggestion discrète pour le panier : une phrase ou rien. */
export function suggestionVente(lignes: Array<Pick<LigneCommande, 'vague' | 'statut'>>): { vague: Vague; texte: string } | null {
  const actives = lignes.filter((l) => l.statut !== 'annulee');
  if (actives.length === 0) return null;
  if (!actives.some((l) => l.vague === 'boisson')) return { vague: 'boisson', texte: 'Aucune boisson pour l\'instant : proposer de quoi boire ?' };
  if (actives.some((l) => l.vague === 'plat') && !actives.some((l) => l.vague === 'dessert')) {
    return { vague: 'dessert', texte: 'Pas encore de dessert : le proposer en fin de repas ?' };
  }
  return null;
}

export type StatutCommande = 'vide' | 'brouillon' | 'en-cours' | 'prete' | 'servie' | 'annulee';

/** Statut de commande dérivé de ses lignes (une ligne prête passe avant le reste). */
export function statutCommande(lignes: Array<Pick<LigneCommande, 'statut'>>): StatutCommande {
  if (lignes.length === 0) return 'vide';
  const s = (x: StatutLigne) => lignes.some((l) => l.statut === x);
  if (lignes.every((l) => l.statut === 'annulee')) return 'annulee';
  if (s('prete')) return 'prete';
  if (s('envoyee') || s('en-preparation')) return 'en-cours';
  if (s('brouillon')) return 'brouillon';
  return 'servie';
}

/** Total TTC des lignes réellement dues (hors brouillon et annulées). */
export function totalCommande(lignes: Array<Pick<LigneCommande, 'prix' | 'quantite' | 'statut'>>): number {
  const t = lignes.filter((l) => l.statut !== 'annulee' && l.statut !== 'brouillon').reduce((s, l) => s + l.prix * l.quantite, 0);
  return Math.round(t * 100) / 100;
}
