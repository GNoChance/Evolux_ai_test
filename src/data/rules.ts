/** Règles métier pures : aucune dépendance au stockage, testées dans rules.test.ts. */
import { FOURNISSEUR_A_DEFINIR, MOTIF_COMPTAGE } from './schemas';
import type { Article, CategoriePerte, Commande, Creneau, Heure, IngredientRecette, Jour, LigneCommande, MouvementStock, PointControle, Pointage, PosteProduction, Produit, Releve, StatutLigne, Unite, VenteJour, Vague } from './schemas';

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

/** Ordre du repas : partout où l'on groupe par vague ou par catégorie (carte, panier, suivi). */
export const ORDRE_VAGUES: Vague[] = ['entree', 'plat', 'dessert', 'boisson'];

export const rangVague = (v: Vague) => ORDRE_VAGUES.indexOf(v);

/** Catégories de la carte dans l'ordre du repas (Entrées, Plats, Desserts, Boissons), les inconnues avec les plats. */
export function trierCategories(categories: string[]): string[] {
  return [...categories].sort((a, b) => rangVague(vagueParDefaut(a)) - rangVague(vagueParDefaut(b)));
}

/** Vagues du premier envoi : les boissons + la première vague de plats présente (entrées, sinon plats, sinon desserts). */
export function vaguesPremierEnvoi(vaguesEnBrouillon: Vague[]): Vague[] {
  const presentes = new Set(vaguesEnBrouillon);
  const premiere = (['entree', 'plat', 'dessert'] as const).find((v) => presentes.has(v));
  return ORDRE_VAGUES.filter((v) => presentes.has(v) && (v === 'boisson' || v === premiere));
}

const NOM_VAGUE_COURT: Record<Vague, string> = { boisson: 'boissons', entree: 'entrées', plat: 'plats', dessert: 'desserts' };

/** Libellé du bouton principal : « Envoyer boissons + entrées ». */
export function libelleEnvoi(vagues: Vague[]): string {
  return `Envoyer ${[...vagues].sort((a, b) => (a === 'boisson' ? -1 : b === 'boisson' ? 1 : rangVague(a) - rangVague(b))).map((v) => NOM_VAGUE_COURT[v]).join(' + ')}`;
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

// ─── Alertes de stock (calculées à la volée, aucune table dédiée) ───
/** Un produit dont la DLC tombe dans ce nombre de jours (ou moins) est à écouler en priorité. */
export const JOURS_DLC_ALERTE = 2;
/** Au-delà de ce nombre de jours sans comptage, on le signale. */
export const JOURS_COMPTAGE_ANCIEN = 7;

/** Produits sous le seuil (ruptures d'abord, puis par taux de remplissage croissant). */
export function produitsSousSeuil(produits: Produit[]): Produit[] {
  return produits
    .filter((p) => niveauStock(p) !== 'ok')
    .sort((a, b) => remplissage(a) - remplissage(b) || a.nom.localeCompare(b.nom, 'fr'));
}

export interface AEcouler {
  produit: Produit;
  /** Négatif si la DLC est dépassée. */
  jours: number;
}

/** Produits en stock dont la DLC est proche (≤ 2 jours) ou dépassée, triés par DLC croissante. */
export function produitsAEcouler(produits: Produit[], aujourdhui: Jour): AEcouler[] {
  const liste: AEcouler[] = [];
  for (const produit of produits) {
    const jours = joursAvantDlc(produit, aujourdhui);
    if (jours !== null && jours <= JOURS_DLC_ALERTE && produit.quantite > 0) liste.push({ produit, jours });
  }
  return liste.sort((a, b) => a.jours - b.jours || a.produit.nom.localeCompare(b.produit.nom, 'fr'));
}

export interface FraicheurComptage {
  /** Jours calendaires depuis le dernier comptage, `null` si jamais compté. */
  jours: number | null;
  libelle: string;
  /** Jamais compté, ou compté il y a plus de JOURS_COMPTAGE_ANCIEN jours. */
  ancien: boolean;
}

export function fraicheurComptage(p: Pick<Produit, 'compteLe'>, maintenant: Date): FraicheurComptage {
  if (!p.compteLe) return { jours: null, libelle: 'Jamais compté', ancien: true };
  const jours = Math.max(0, Math.round((dateDe(jourDe(maintenant)).getTime() - dateDe(jourDe(new Date(p.compteLe))).getTime()) / 86_400_000));
  const libelle = jours === 0 ? "Compté aujourd'hui" : `Compté il y a ${jours} j`;
  return { jours, libelle, ancien: jours > JOURS_COMPTAGE_ANCIEN };
}

export interface AlertesStock {
  sousSeuil: Produit[];
  aEcouler: AEcouler[];
  /** Produits jamais comptés ou comptés il y a trop longtemps, les plus anciens d'abord. */
  comptageAncien: Array<{ produit: Produit; fraicheur: FraicheurComptage }>;
}

export function alertesStock(produits: Produit[], maintenant: Date): AlertesStock {
  const comptageAncien = produits
    .map((produit) => ({ produit, fraicheur: fraicheurComptage(produit, maintenant) }))
    .filter((x) => x.fraicheur.ancien)
    .sort((a, b) => (b.fraicheur.jours ?? Infinity) - (a.fraicheur.jours ?? Infinity) || a.produit.nom.localeCompare(b.produit.nom, 'fr'));
  return { sousSeuil: produitsSousSeuil(produits), aEcouler: produitsAEcouler(produits, jourDe(maintenant)), comptageAncien };
}

// ─── Coût matière et marge par plat ───
/** TVA de la restauration sur place : prix HT = prix TTC / 1,1. */
export const TVA_RESTAURATION = 0.1;
/** TVA des boissons alcoolisées : prix HT = prix TTC / 1,2. */
export const TVA_ALCOOL = 0.2;

/** Taux de TVA d'un article : le sien, sinon 10 %. */
export const tauxTva = (article: Pick<Article, 'tva'>): number => article.tva ?? TVA_RESTAURATION;
/** Au-delà de ce ratio coût matière / prix HT, le plat est signalé. */
export const SEUIL_COUT_MATIERE = 0.3;

const arrondi2 = (n: number) => Math.round(n * 100) / 100;

/** Σ (quantité de la recette × prix d'achat). Un ingrédient inconnu compte pour 0. */
export function coutMatiere(article: Pick<Article, 'recette'>, produits: Produit[]): number {
  const parId = new Map(produits.map((p) => [p.id, p]));
  return arrondi2(article.recette.reduce((s, ing) => s + ing.quantite * (parId.get(ing.produitId)?.prixAchat ?? 0), 0));
}

export interface MargePlat {
  prixHT: number;
  cout: number;
  marge: number; // € HT
  ratio: number; // coût matière / prix HT
  /** Ratio au-dessus du seuil de 30 %. */
  alerte: boolean;
  /** Recette vide ou ingrédient introuvable : le coût est sous-estimé. */
  incomplet: boolean;
}

export function margePlat(article: Pick<Article, 'prix' | 'recette' | 'tva'>, produits: Produit[]): MargePlat {
  const prixHT = arrondi2(article.prix / (1 + tauxTva(article)));
  const cout = coutMatiere(article, produits);
  const ids = new Set(produits.map((p) => p.id));
  return {
    prixHT,
    cout,
    marge: arrondi2(prixHT - cout),
    ratio: prixHT > 0 ? cout / prixHT : 0,
    alerte: prixHT > 0 && cout / prixHT > SEUIL_COUT_MATIERE,
    incomplet: article.recette.length === 0 || article.recette.some((i) => !ids.has(i.produitId)),
  };
}

// ─── Suggestion de commande fournisseur (brouillon, jamais envoyé) ───
/** Quantité visée après livraison : deux fois le seuil. */
export const COEFF_REAPPRO = 2;

/** Pièces : entier au-dessus ; kg et L : demi-unité au-dessus. */
export function arrondiCommande(quantite: number, unite: Unite): number {
  if (unite === 'pièce') return Math.ceil(quantite - 1e-9);
  return Math.ceil(quantite * 2 - 1e-9) / 2;
}

export interface LigneSuggestion {
  produit: Produit;
  quantite: number;
  montant: number; // € HT estimé
}
export interface CommandeSuggeree {
  fournisseur: string;
  lignes: LigneSuggestion[];
  total: number;
}

export function suggererCommande(produits: Produit[]): CommandeSuggeree[] {
  const groupes = new Map<string, LigneSuggestion[]>();
  for (const produit of produitsSousSeuil(produits)) {
    const quantite = arrondiCommande(COEFF_REAPPRO * produit.seuil - produit.quantite, produit.unite);
    if (quantite <= 0) continue;
    const fournisseur = produit.fournisseur ?? FOURNISSEUR_A_DEFINIR;
    const liste = groupes.get(fournisseur) ?? [];
    liste.push({ produit, quantite, montant: arrondi2(quantite * produit.prixAchat) });
    groupes.set(fournisseur, liste);
  }
  return [...groupes.entries()]
    .map(([fournisseur, lignes]) => ({
      fournisseur,
      lignes: lignes.sort((a, b) => a.produit.nom.localeCompare(b.produit.nom, 'fr')),
      total: arrondi2(lignes.reduce((s, l) => s + l.montant, 0)),
    }))
    .sort((a, b) => Number(a.fournisseur === FOURNISSEUR_A_DEFINIR) - Number(b.fournisseur === FOURNISSEUR_A_DEFINIR) || a.fournisseur.localeCompare(b.fournisseur, 'fr'));
}

/** Total d'une commande suggérée après modification des quantités. */
export function totalCommandeFournisseur(lignes: Array<{ produit: Pick<Produit, 'prixAchat'>; quantite: number }>): number {
  return arrondi2(lignes.reduce((s, l) => s + l.quantite * l.produit.prixAchat, 0));
}

// ─── Pertes ───
export interface SynthesePerte {
  categorie: CategoriePerte;
  /** Valeur perdue, € HT (quantité × coût unitaire du moment). */
  euros: number;
  nb: number;
  /** Quantités perdues, par unité (on n'additionne jamais des kg et des pièces). */
  quantites: Partial<Record<Unite, number>>;
}

export interface EcartInventaire {
  /** Valeur manquante, € HT (positive). */
  euros: number;
  nb: number;
  quantites: Partial<Record<Unite, number>>;
}

/**
 * Synthèse des pertes par motif sur [debut, fin] (jours inclus), annulations après préparation comprises.
 * `total` ne couvre que les pertes déclarées. Les écarts de comptage négatifs (manquants non expliqués)
 * sont à part dans `ecart` ; les écarts positifs (surplus) sont ignorés.
 */
export function syntheseDesPertes(mouvements: MouvementStock[], produits: Produit[], debut: Jour, fin: Jour): { lignes: SynthesePerte[]; total: number; ecart: EcartInventaire } {
  const unites = new Map(produits.map((p) => [p.id, p.unite]));
  const parCategorie = new Map<CategoriePerte, SynthesePerte>();
  const ecart: EcartInventaire = { euros: 0, nb: 0, quantites: {} };
  for (const m of mouvements) {
    const jour = jourDe(new Date(m.date));
    if (jour < debut || jour > fin) continue;
    if (m.type === 'ajustement' && m.motif === MOTIF_COMPTAGE && m.quantite < 0) {
      ecart.euros += -m.quantite * m.coutUnitaire;
      ecart.nb += 1;
      const u = unites.get(m.produitId);
      if (u) ecart.quantites[u] = Math.round(((ecart.quantites[u] ?? 0) - m.quantite) * 1000) / 1000;
      continue;
    }
    if (m.type !== 'perte') continue;
    const perdu = m.perdu ?? -m.quantite;
    const categorie = m.categoriePerte ?? 'autre';
    const l = parCategorie.get(categorie) ?? { categorie, euros: 0, nb: 0, quantites: {} };
    l.euros += perdu * m.coutUnitaire;
    l.nb += 1;
    const u = unites.get(m.produitId);
    if (u) l.quantites[u] = Math.round(((l.quantites[u] ?? 0) + perdu) * 1000) / 1000;
    parCategorie.set(categorie, l);
  }
  const lignes = [...parCategorie.values()].map((l) => ({ ...l, euros: arrondi2(l.euros) })).sort((a, b) => b.euros - a.euros);
  return { lignes, total: arrondi2(lignes.reduce((s, l) => s + l.euros, 0)), ecart: { ...ecart, euros: arrondi2(ecart.euros) } };
}

// ─── Récap de fin de service ───
export interface RecapService {
  tables: number;
  /** Tables encore ouvertes au moment du récap. */
  ouvertes: number;
  couverts: number;
  /** Chiffre d'affaires TTC des lignes dues (hors brouillons et annulations). */
  ca: number;
  /** CA par couvert ; null sans couvert. */
  ticketMoyen: number | null;
  /** Délai moyen envoi → prêt, en minutes, par poste ; null si aucune ligne prête. */
  tempsPrepa: Record<PosteProduction, number | null>;
  lignesPretes: Record<PosteProduction, number>;
  /** Articles les plus vendus, par quantité décroissante. */
  top: Array<{ nom: string; quantite: number; ca: number }>;
  annulations: number;
  /** Lignes annulées alors que la préparation était lancée. */
  pertes: number;
  /** Valeur de vente des lignes perdues, € TTC. */
  montantPertes: number;
}

/** Commandes ouvertes ce jour-là (heure locale). */
export function commandesDuJour(commandes: Commande[], jour: Jour): Commande[] {
  return commandes.filter((c) => jourDe(new Date(c.ouverteA)) === jour);
}

/** Synthèse d'un service à partir de ses commandes : volumes, CA, délais par poste, top des ventes, annulations. */
export function recapService(commandes: Commande[], nbTop = 5): RecapService {
  const avecLignes = commandes.filter((c) => c.lignes.some((l) => l.statut !== 'brouillon'));
  const couverts = avecLignes.reduce((s, c) => s + c.couverts, 0);
  const ca = arrondi2(avecLignes.reduce((s, c) => s + totalCommande(c.lignes), 0));
  const lignes = avecLignes.flatMap((c) => c.lignes);

  const delais: Record<PosteProduction, number[]> = { bar: [], cuisine: [] };
  for (const l of lignes) {
    if (l.statut === 'annulee' || !l.envoyeeA || !l.preteA) continue;
    delais[l.poste].push(Math.max(0, (new Date(l.preteA).getTime() - new Date(l.envoyeeA).getTime()) / 60_000));
  }
  const moyenne = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);

  const parArticle = new Map<string, { nom: string; quantite: number; ca: number }>();
  for (const l of lignes) {
    if (l.statut === 'annulee' || l.statut === 'brouillon') continue;
    const a = parArticle.get(l.articleId) ?? { nom: l.nom, quantite: 0, ca: 0 };
    a.quantite += l.quantite;
    a.ca = arrondi2(a.ca + l.prix * l.quantite);
    parArticle.set(l.articleId, a);
  }

  const annulees = lignes.filter((l) => l.statut === 'annulee' && l.envoyeeA);
  const perdues = annulees.filter((l) => l.perte);
  return {
    tables: avecLignes.length,
    ouvertes: avecLignes.filter((c) => !c.clotureeA).length,
    couverts,
    ca,
    ticketMoyen: couverts ? arrondi2(ca / couverts) : null,
    tempsPrepa: { bar: moyenne(delais.bar), cuisine: moyenne(delais.cuisine) },
    lignesPretes: { bar: delais.bar.length, cuisine: delais.cuisine.length },
    top: [...parArticle.values()].sort((a, b) => b.quantite - a.quantite || b.ca - a.ca || a.nom.localeCompare(b.nom, 'fr')).slice(0, nbTop),
    annulations: annulees.length,
    pertes: perdues.length,
    montantPertes: arrondi2(perdues.reduce((s, l) => s + l.prix * l.quantite, 0)),
  };
}

// ─── Service → Chiffres ───
/** Une table ouverte avant cette heure compte pour le midi, après pour le soir. */
export const HEURE_BASCULE_SOIR = 16;

export const creneauService = (ouverteA: Date): 'midi' | 'soir' => (ouverteA.getHours() < HEURE_BASCULE_SOIR ? 'midi' : 'soir');

/** Ajoute l'addition d'une table libérée au CA du jour (midi ou soir) sans toucher au reste de la saisie. */
export function ajouterVenteService(
  avant: VenteJour | undefined,
  a: { jour: Jour; objectif: number; montant: number; couverts: number; creneau: 'midi' | 'soir' },
): VenteJour {
  // Jour sans détail midi/soir : le montant déjà connu reste compté au midi pour ne rien perdre.
  const midi = avant?.midi ?? (avant && avant.soir === undefined ? avant.montant : 0);
  const soir = avant?.soir ?? 0;
  const v: VenteJour = {
    ...avant,
    jour: a.jour,
    objectif: avant?.objectif ?? a.objectif,
    midi: arrondi2(midi + (a.creneau === 'midi' ? a.montant : 0)),
    soir: arrondi2(soir + (a.creneau === 'soir' ? a.montant : 0)),
    couvertsMidi: (avant?.couvertsMidi ?? 0) + (a.creneau === 'midi' ? a.couverts : 0),
    couvertsSoir: (avant?.couvertsSoir ?? 0) + (a.creneau === 'soir' ? a.couverts : 0),
    depuisService: arrondi2((avant?.depuisService ?? 0) + a.montant),
    montant: 0,
  };
  v.montant = arrondi2((v.midi ?? 0) + (v.soir ?? 0));
  return v;
}
