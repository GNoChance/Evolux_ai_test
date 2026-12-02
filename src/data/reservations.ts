/** Règles de réservation pures (démo : constantes), testées dans reservations.test.ts. */
import { ajouterJours, dateDe, jourDe } from './rules';
import type { CreneauDispo, DemandeReservation, Heure, Jour, Origine, Reservation, Service, StatutReservation } from './schemas';

export const REGLES = {
  services: {
    midi: { debut: '12:00', fin: '13:30', capacite: 40 },
    soir: { debut: '19:00', fin: '21:30', capacite: 60 },
  },
  pasMinutes: 30,
  personnesMaxEnLigne: 8,
  personnesMaxTelephone: 30,
  joursAVenir: 30,
  delaiMinutes: 60,
  // « No-show » ne se propose qu'une fois ce retard dépassé : avant, le client est juste en retard.
  noShowApresMinutes: 15,
  // Une réservation tient sa ou ses tables 1 h 45 (plan de table, passage, conversion des anciennes données).
  dureeTableMinutes: 105,
} as const;

export const SERVICES: Service[] = ['midi', 'soir'];

export const ERREURS = {
  nom: 'Le nom est obligatoire.',
  telephone: 'Le numéro de téléphone doit contenir au moins 10 chiffres.',
  email: "L'adresse e-mail n'est pas valide.",
  personnesEnLigne: 'Pour plus de 8 personnes, appelez le restaurant.',
  personnes: 'Le nombre de personnes est invalide.',
  fenetre: "Les réservations en ligne sont ouvertes jusqu'à 30 jours à l'avance.",
  passe: 'Ce créneau est déjà passé.',
  creneau: "Ce créneau n'existe pas.",
  complet: "Ce créneau n'est plus disponible.",
} as const;

const enMinutes = (h: Heure) => {
  const [hh, mm] = h.split(':').map(Number) as [number, number];
  return hh * 60 + mm;
};
const enHeure = (m: number): Heure => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function creneauxDuService(service: Service): Heure[] {
  const { debut, fin } = REGLES.services[service];
  const heures: Heure[] = [];
  for (let m = enMinutes(debut); m <= enMinutes(fin); m += REGLES.pasMinutes) heures.push(enHeure(m));
  return heures;
}

export function serviceDe(heure: Heure): Service | null {
  return SERVICES.find((s) => creneauxDuService(s).includes(heure)) ?? null;
}

/** Couverts qui occupent le service : tout sauf les annulées. */
export function couvertsReserves(reservations: Reservation[], jour: Jour, service: Service): number {
  return reservations.filter((r) => r.jour === jour && r.service === service && r.statut !== 'annulee' && r.statut !== 'absente').reduce((s, r) => s + r.personnes, 0);
}

function personnesValides(personnes: number, origine: Origine): boolean {
  const max = origine === 'en-ligne' ? REGLES.personnesMaxEnLigne : REGLES.personnesMaxTelephone;
  return Number.isInteger(personnes) && personnes >= 1 && personnes <= max;
}

function jourOuvert(jour: Jour, maintenant: Date, origine: Origine): boolean {
  const auj = jourDe(maintenant);
  if (jour < auj) return false;
  return origine === 'telephone' || jour <= ajouterJours(auj, REGLES.joursAVenir);
}

function assezTot(jour: Jour, heure: Heure, maintenant: Date): boolean {
  return dateDe(jour, heure).getTime() >= maintenant.getTime() + REGLES.delaiMinutes * 60_000;
}

/**
 * Créneaux d'un jour pour un groupe. En ligne : délai, fenêtre et capacité s'appliquent.
 * Par téléphone : tout créneau d'un jour ≥ aujourd'hui est proposé, `depasse` signale le surbooking.
 */
export function creneauxDisponibles(jour: Jour, personnes: number, reservations: Reservation[], maintenant: Date, origine: Origine): CreneauDispo[] {
  if (!personnesValides(personnes, origine) || !jourOuvert(jour, maintenant, origine)) return [];
  return SERVICES.flatMap((service) => {
    const capacite = REGLES.services[service].capacite;
    const couverts = couvertsReserves(reservations, jour, service);
    const depasse = couverts + personnes > capacite;
    return creneauxDuService(service).map((heure) => ({
      heure,
      service,
      couverts,
      capacite,
      depasse,
      disponible: origine === 'telephone' || (!depasse && assezTot(jour, heure, maintenant)),
    }));
  });
}

/** Pourquoi un créneau choisi n'est plus réservable en ligne : plein, ou trop proche / passé. */
export function raisonIndisponible(c: CreneauDispo | undefined): string {
  return c?.depasse ? ERREURS.complet : ERREURS.passe;
}

/** Chiffres seuls ; un numéro français en +33 ou 0033 est ramené à 0X… (un même client, quelle que soit l'écriture). */
export function normaliserTelephone(t: string): string {
  const s = t.trim();
  const chiffres = s.replace(/\D/g, '');
  if (s.startsWith('+33')) return '0' + chiffres.slice(2);
  if (!s.startsWith('+') && chiffres.startsWith('0033')) return '0' + chiffres.slice(4);
  return (s.startsWith('+') ? '+' : '') + chiffres;
}

/** Message d'erreur affichable tel quel, ou `null` si la demande est acceptable. */
export const normaliserEmail = (e: string) => e.trim().toLowerCase();
/** Volontairement simple : un @, un point dans le domaine, pas d'espace. L'envoi réel dira le reste. */
export const emailValide = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normaliserEmail(e));

export function verifierDemande(d: DemandeReservation, reservations: Reservation[], maintenant: Date): string | null {
  if (!d.nom.trim()) return ERREURS.nom;
  if (normaliserTelephone(d.telephone).replace('+', '').length < 10) return ERREURS.telephone;
  if (d.email?.trim() && !emailValide(d.email)) return ERREURS.email;
  if (!personnesValides(d.personnes, d.origine)) {
    return d.origine === 'en-ligne' && Number.isInteger(d.personnes) && d.personnes > REGLES.personnesMaxEnLigne ? ERREURS.personnesEnLigne : ERREURS.personnes;
  }
  const service = serviceDe(d.heure);
  if (!service) return ERREURS.creneau;
  const auj = jourDe(maintenant);
  if (d.jour < auj) return ERREURS.passe;
  if (d.origine !== 'en-ligne') return null; // l'équipe peut dépasser les règles du module en ligne
  if (d.jour > ajouterJours(auj, REGLES.joursAVenir)) return ERREURS.fenetre;
  if (!assezTot(d.jour, d.heure, maintenant)) return ERREURS.passe;
  if (couvertsReserves(reservations, d.jour, service) + d.personnes > REGLES.services[service].capacite) return ERREURS.complet;
  return null;
}

// ─── Statuts du service (comme le logiciel Evolux-AI) ───
export const LIBELLES_STATUT: Record<StatutReservation, string> = {
  confirmee: 'Confirmée',
  arrivee: 'Arrivée',
  installee: 'Installée',
  terminee: 'Terminée',
  absente: 'Absente',
  annulee: 'Annulée',
};
const TRANSITIONS: Record<StatutReservation, StatutReservation[]> = {
  confirmee: ['arrivee', 'installee', 'absente', 'annulee'],
  arrivee: ['installee', 'annulee'],
  installee: ['terminee'],
  absente: ['confirmee'], // « Rouvrir »
  terminee: [],
  annulee: [],
};
// Défensif : un statut inconnu (ancienne version de l'app) n'a aucune transition, sans planter.
export const transitionOk = (de: StatutReservation, vers: StatutReservation) => (TRANSITIONS[de] ?? []).includes(vers);
export const transitionsDe = (de: StatutReservation) => [...(TRANSITIONS[de] ?? [])];

/**
 * Lecture tolérante des réservations écrites par une version précédente de l'app :
 * « venue » → terminée si le repas est fini, sinon installée (avec table) ou arrivée ;
 * « no-show » → absente ; tableId → tableIds. Une réservation déjà au format actuel est rendue telle quelle.
 */
export function normaliserReservation(brute: Reservation, maintenant: Date): Reservation {
  const { tableId, ...r } = brute as Reservation & { tableId?: string };
  const statut = r.statut as string;
  if (statut !== 'venue' && statut !== 'no-show' && !tableId) return brute;
  const lue: Reservation = { ...r, ...(tableId && !r.tableIds?.length ? { tableIds: [tableId] } : {}) };
  if (statut === 'no-show') lue.statut = 'absente';
  if (statut === 'venue') {
    const fin = dateDe(r.jour, r.heure).getTime() + REGLES.dureeTableMinutes * 60_000;
    if (fin <= maintenant.getTime()) Object.assign(lue, { statut: 'terminee', termineeLe: new Date(fin).toISOString() });
    else lue.statut = lue.tableIds?.length ? 'installee' : 'arrivee';
  }
  return lue;
}

/**
 * Service en cours pour un passage : de 30 min avant le premier créneau jusqu'à la fin du dernier repas
 * (dernier créneau + durée d'une table). Hors de ces plages, pas de passage.
 */
export function serviceEnCours(maintenant: Date): Service | null {
  const m = maintenant.getHours() * 60 + maintenant.getMinutes();
  for (const service of SERVICES) {
    const { debut, fin } = REGLES.services[service];
    if (m >= enMinutes(debut) - 30 && m < enMinutes(fin) + REGLES.dureeTableMinutes) return service;
  }
  return null;
}

export const ERREURS_SERVICE = {
  introuvable: 'Cette réservation n’existe plus.',
  transition: 'Ce changement d’état n’est pas possible pour cette réservation.',
  tableRequise: 'Choisis une table avant d’installer ces clients.',
  aucunService: 'Aucun service en cours : un passage ne peut être installé que pendant le service.',
  aChange: 'Cette réservation a changé entre-temps : rien n’a été annulé.',
} as const;

export type ActionCarte = 'arriver' | 'installer' | 'terminer' | 'placer' | 'rouvrir' | 'appeler' | 'absente';

/** Boutons d'une carte de réservation selon son statut et l'heure : le geste utile du moment, rien d'autre. */
export function actionsCarte(r: Reservation, maintenant: Date): { principale: ActionCarte | null; secondaire: ActionCarte | null } {
  switch (r.statut) {
    case 'confirmee': {
      const enRetard = maintenant.getTime() >= dateDe(r.jour, r.heure).getTime() + REGLES.noShowApresMinutes * 60_000;
      return { principale: 'arriver', secondaire: enRetard ? 'absente' : r.telephone ? 'appeler' : null };
    }
    case 'arrivee':
      return { principale: r.tableIds?.length ? 'installer' : 'placer', secondaire: null };
    case 'installee':
      return { principale: 'terminer', secondaire: null };
    case 'absente':
      return { principale: 'rouvrir', secondaire: null };
    default:
      return { principale: null, secondaire: null };
  }
}

/** Réservation déjà prise par ce numéro ce jour-là sur ce service (« Ce client a déjà une réservation à 20:00 »). */
export function doublonDe(d: DemandeReservation, reservations: Reservation[]): Reservation | null {
  const tel = normaliserTelephone(d.telephone);
  const service = serviceDe(d.heure);
  if (tel.replace('+', '').length < 6 || !service) return null;
  return (
    reservations.find(
      (r) => r.jour === d.jour && r.service === service && r.statut !== 'annulee' && r.statut !== 'absente' && r.telephone && normaliserTelephone(r.telephone) === tel,
    ) ?? null
  );
}
