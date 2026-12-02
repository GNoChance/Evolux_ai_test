/** Schémas métier. Les dates sont en ISO : jour `YYYY-MM-DD`, heure `HH:MM`, horodatage ISO complet. */

export type Id = string;
export type Jour = string; // YYYY-MM-DD
export type Heure = string; // HH:MM

export type Unite = 'kg' | 'L' | 'pièce';
export type Zone = 'chambre-froide' | 'sec' | 'surgele' | 'boissons';

export interface Produit {
  id: Id;
  nom: string;
  zone: Zone;
  unite: Unite;
  quantite: number;
  seuil: number;
  prixAchat: number; // € HT par unité
  dlc?: Jour;
  /** Fournisseur habituel (sert à grouper la commande suggérée). */
  fournisseur?: string;
  /** Horodatage ISO du dernier comptage physique. */
  compteLe?: string;
}

// ─── Journal des mouvements de stock ───
export type TypeMouvement = 'initial' | 'vente' | 'annulation' | 'perte' | 'livraison' | 'ajustement';
export type MotifPerte = 'casse' | 'dlc' | 'repas-personnel' | 'offert' | 'autre';
/** Catégorie d'une perte : les motifs déclarés, plus l'annulation d'un plat déjà lancé. */
export type CategoriePerte = MotifPerte | 'annulation';

export interface MouvementStock {
  id: Id;
  produitId: Id;
  type: TypeMouvement;
  /** Variation signée, dans l'unité du produit (0 pour une perte déjà décomptée à la vente). */
  quantite: number;
  avant: number;
  apres: number;
  date: string; // ISO
  motif?: string;
  /** Ligne de commande ou livraison à l'origine du mouvement. */
  refId?: Id;
  /** € HT par unité au moment du mouvement (prix d'achat du produit). */
  coutUnitaire: number;
  /** Pour une perte : catégorie, afin de faire la synthèse par motif. */
  categoriePerte?: CategoriePerte;
  /** Pour une perte : quantité réellement perdue (positive), même si le stock n'a pas bougé. */
  perdu?: number;
}

/** Motif des mouvements `ajustement` écrits par un comptage physique. */
export const MOTIF_COMPTAGE = 'Comptage';

export const FOURNISSEUR_A_DEFINIR = 'Fournisseur à définir';

export const TYPES_MOUVEMENT: Record<TypeMouvement, string> = {
  initial: 'Stock initial',
  vente: 'Vente',
  annulation: 'Annulation',
  perte: 'Perte',
  livraison: 'Livraison',
  ajustement: 'Ajustement',
};

export const MOTIFS_PERTE: Record<MotifPerte, string> = {
  casse: 'Casse',
  dlc: 'DLC dépassée',
  'repas-personnel': 'Repas du personnel',
  offert: 'Offert',
  autre: 'Autre',
};

export const CATEGORIES_PERTE: Record<CategoriePerte, string> = { ...MOTIFS_PERTE, annulation: 'Annulation après préparation' };

export type Poste = 'Cuisine' | 'Salle' | 'Plonge' | 'Gérance';

export interface Employe {
  id: Id;
  prenom: string;
  poste: Poste;
}

export interface Creneau {
  id: Id;
  employeId: Id;
  jour: Jour;
  debut: Heure;
  fin: Heure;
  poste: Poste;
}

export interface Pointage {
  id: Id;
  employeId: Id;
  jour: Jour;
  arrivee: string; // ISO
  depart?: string; // ISO
}

export interface LigneLivraison {
  produitId: Id;
  nom: string;
  unite: Unite;
  attendu: number;
  recu?: number;
  conforme?: boolean;
}

export type StatutLivraison = 'attendue' | 'controlee';

export interface Livraison {
  id: Id;
  fournisseur: string;
  jour: Jour;
  heurePrevue: Heure;
  statut: StatutLivraison;
  lignes: LigneLivraison[];
  recuPar?: Id;
  controleeA?: string; // ISO
}

export type TypeControle = 'temperature' | 'tache';

export interface PointControle {
  id: Id;
  libelle: string;
  zone: string;
  type: TypeControle;
  min?: number; // °C
  max?: number; // °C
  moment: 'ouverture' | 'service' | 'fermeture';
}

export interface Releve {
  id: Id; // `${pointId}:${jour}`
  pointId: Id;
  jour: Jour;
  valeur?: number;
  fait: boolean;
  par: Id;
  heure: string; // ISO
}

export interface VenteJour {
  jour: Jour; // clé
  montant: number; // € TTC, = midi + soir quand le détail est saisi
  objectif: number;
  midi?: number; // € TTC
  soir?: number; // € TTC
  couvertsMidi?: number;
  couvertsSoir?: number;
  saisiLe?: string; // ISO, dernière saisie manuelle
}

export interface SaisieCA {
  jour: Jour;
  midi: number;
  soir: number;
  couvertsMidi: number;
  couvertsSoir: number;
}

// ─── Réservations ───
export type Service = 'midi' | 'soir';
/** Le chemin du service, comme le logiciel Evolux-AI : confirmée → arrivée → installée → terminée ; absente ; annulée. */
export type StatutReservation = 'confirmee' | 'arrivee' | 'installee' | 'terminee' | 'absente' | 'annulee';
/** en-ligne : module du site ; telephone / sur-place : saisie de l'équipe ; passage : client sans réservation. */
export type Origine = 'en-ligne' | 'telephone' | 'sur-place' | 'passage';
export interface EvenementReservation {
  a: string; // ISO
  texte: string; // « État : Confirmée → Arrivée », « Tables : — → Table 3 »…
}

export interface Reservation {
  id: Id;
  jour: Jour;
  heure: Heure; // créneau choisi, ex. '20:00'
  service: Service;
  personnes: number;
  nom: string;
  telephone: string; // normalisé : chiffres, « + » initial éventuel
  email?: string; // normalisé : minuscules, sans espaces
  /** ISO : date à laquelle le client a accepté de recevoir les nouvelles du restaurant (preuve du consentement). */
  consentementLe?: string;
  note?: string;
  /** Tables choisies par l'équipe (plan de table) ; aucune = pas encore placée. */
  tableIds?: Id[];
  statut: StatutReservation;
  origine: Origine;
  creeeLe: string; // ISO
  vueLe?: string; // ISO, première fois que l'équipe l'a vue
  arriveeLe?: string;
  installeeLe?: string;
  termineeLe?: string;
  annuleeLe?: string;
  motifAnnulation?: string;
  historique?: EvenementReservation[];
}

export interface DemandeReservation {
  jour: Jour;
  heure: Heure;
  personnes: number;
  nom: string;
  telephone: string;
  email?: string;
  /** Accepte de recevoir les nouvelles par e-mail ; ignoré sans e-mail. */
  consentement?: boolean;
  note?: string;
  origine: Origine;
}

export interface CreneauDispo {
  heure: Heure;
  service: Service;
  disponible: boolean;
  couverts: number; // déjà réservés sur le service
  capacite: number;
  depasse: boolean; // couverts + personnes > capacité
}

export const ZONES: Record<Zone, string> = {
  'chambre-froide': 'Chambre froide',
  sec: 'Réserve sèche',
  surgele: 'Surgelés',
  boissons: 'Boissons',
};

// ─── Prise de commande ───
export type PosteProduction = 'bar' | 'cuisine';
export type Vague = 'boisson' | 'entree' | 'plat' | 'dessert';
export type StatutLigne = 'brouillon' | 'envoyee' | 'en-preparation' | 'prete' | 'servie' | 'annulee';

/** Quantité d'un produit du stock consommée par une portion (dans l'unité du produit). */
export interface IngredientRecette {
  produitId: Id;
  quantite: number;
}

export interface OptionArticle {
  libelle: string; // ex. « Cuisson »
  choix: string[];
}

export interface Article {
  id: Id;
  nom: string;
  categorie: string; // Entrées, Plats, Desserts, Boissons…
  prix: number; // € TTC
  poste: PosteProduction;
  recette: IngredientRecette[];
  options?: OptionArticle;
  allergenes?: string[];
  /** Taux de TVA (0,1 ou 0,2). Absent : 10 % (restauration), voir `tauxTva`. */
  tva?: number;
}

export interface TableSalle {
  id: Id;
  nom: string;
  places: number;
}

export interface LigneCommande {
  id: Id;
  articleId: Id;
  nom: string;
  prix: number; // figé à la vente
  quantite: number;
  poste: PosteProduction;
  vague: Vague;
  statut: StatutLigne;
  note?: string;
  allergie?: string; // champ dédié, jamais mélangé à la note
  options?: string; // choix retenu (ex. « À point »)
  creeeA: string; // ISO
  envoyeeA?: string;
  priseEnChargeA?: string;
  preteA?: string;
  servieA?: string;
  annuleeA?: string;
  motifAnnulation?: string;
  /** Vrai si le produit était déjà lancé : le stock n'est pas réintégré. */
  perte?: boolean;
  /** Ce qui a réellement été retiré du stock à l'envoi (sert à réintégrer à l'identique). */
  consommation?: IngredientRecette[];
}

export interface EvenementCommande {
  a: string; // ISO
  par: string; // Salle, Bar, Cuisine
  action: string;
}

export interface Commande {
  id: Id;
  tableId: Id;
  couverts: number;
  ouverteA: string; // ISO
  clotureeA?: string;
  lignes: LigneCommande[];
  historique: EvenementCommande[];
}

export const VAGUES: Record<Vague, string> = {
  boisson: 'Boissons',
  entree: 'Entrées',
  plat: 'Plats',
  dessert: 'Desserts',
};
