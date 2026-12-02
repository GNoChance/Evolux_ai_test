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
}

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
export type StatutReservation = 'confirmee' | 'annulee' | 'venue' | 'no-show';
export type Origine = 'en-ligne' | 'telephone';

export interface Reservation {
  id: Id;
  jour: Jour;
  heure: Heure; // créneau choisi, ex. '20:00'
  service: Service;
  personnes: number;
  nom: string;
  telephone: string; // normalisé : chiffres, « + » initial éventuel
  note?: string;
  statut: StatutReservation;
  origine: Origine;
  creeeLe: string; // ISO
  vueLe?: string; // ISO, première fois que l'équipe l'a vue
}

export interface DemandeReservation {
  jour: Jour;
  heure: Heure;
  personnes: number;
  nom: string;
  telephone: string;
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
