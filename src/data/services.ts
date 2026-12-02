/**
 * Couche service. Les écrans ne parlent qu'à `services` : pour brancher Supabase,
 * on écrit une autre implémentation de `Services` sans toucher aux composants.
 */
import { ouvrirDB, type DB } from './db';
import { dateDe, jourDe, lundiDe, ajouterJours } from './rules';
import { creneauxDisponibles, normaliserTelephone, serviceDe, verifierDemande } from './reservations';
import type {
  CreneauDispo,
  Creneau,
  DemandeReservation,
  Employe,
  Id,
  Jour,
  Livraison,
  Origine,
  PointControle,
  Pointage,
  Produit,
  Releve,
  Reservation,
  SaisieCA,
  StatutReservation,
  VenteJour,
} from './schemas';
import { OBJECTIFS_SEMAINE } from './seed';

export interface StockService {
  lister(): Promise<Produit[]>;
  ajuster(id: Id, quantite: number): Promise<void>;
}
export interface EquipeService {
  employes(): Promise<Employe[]>;
  creneauxSemaine(jour: Jour): Promise<Creneau[]>;
  pointagesDuJour(jour: Jour): Promise<Pointage[]>;
  pointerArrivee(employeId: Id, maintenant?: Date): Promise<void>;
  pointerDepart(employeId: Id, maintenant?: Date): Promise<void>;
}
export interface ReceptionService {
  duJour(jour: Jour): Promise<Livraison[]>;
  aVenir(jour: Jour): Promise<Livraison[]>;
  obtenir(id: Id): Promise<Livraison | undefined>;
  valider(id: Id, lignes: Livraison['lignes'], recuPar: Id, maintenant?: Date): Promise<void>;
}
export interface HaccpService {
  points(): Promise<PointControle[]>;
  releves(jour: Jour): Promise<Releve[]>;
  enregistrer(r: Omit<Releve, 'id' | 'heure'>, maintenant?: Date): Promise<void>;
}
export interface VentesService {
  derniersJours(n: number, jour: Jour): Promise<VenteJour[]>;
  /** Un enregistrement par jour de debut à fin inclus (0 € si rien de saisi). */
  periode(debut: Jour, fin: Jour): Promise<VenteJour[]>;
  /** Saisie du CA midi/soir et des couverts. Refuse les jours à venir. */
  enregistrer(s: SaisieCA, maintenant?: Date): Promise<void>;
}
export interface ReservationsService {
  /** Réservations d'un jour, triées par heure puis par date de création. */
  duJour(jour: Jour): Promise<Reservation[]>;
  /** Couverts réservés (hors annulées, midi + soir) pour chaque jour de debut à fin inclus. */
  couvertsParJour(debut: Jour, fin: Jour): Promise<Record<Jour, number>>;
  disponibilites(jour: Jour, personnes: number, origine: Origine, maintenant?: Date): Promise<CreneauDispo[]>;
  /** Revérifie la demande dans la transaction d'écriture ; rejette avec un message affichable. */
  reserver(d: DemandeReservation, maintenant?: Date): Promise<Reservation>;
  changerStatut(id: Id, statut: StatutReservation): Promise<void>;
  marquerVues(ids: Id[], maintenant?: Date): Promise<void>;
}
export interface Services {
  stock: StockService;
  equipe: EquipeService;
  reception: ReceptionService;
  haccp: HaccpService;
  ventes: VentesService;
  reservations: ReservationsService;
}

// ─── Bus de changement : les écrans se rafraîchissent après chaque écriture, ───
// ─── y compris celles des autres onglets (BroadcastChannel, même origine).   ───
type MessageCanal = { type: 'change' } | { type: 'reservation'; reservation: Reservation };
const bus = new EventTarget();
const nouvelles = new Set<(r: Reservation) => void>();
let canal: BroadcastChannel | null | undefined;

function leCanal(): BroadcastChannel | null {
  if (canal !== undefined) return canal;
  if (typeof BroadcastChannel === 'undefined') return (canal = null);
  canal = new BroadcastChannel('evolux');
  canal.onmessage = (e: MessageEvent<MessageCanal>) => {
    bus.dispatchEvent(new Event('change'));
    if (e.data?.type === 'reservation') for (const fn of nouvelles) fn(e.data.reservation);
  };
  // Node (tests) : ne pas retenir le processus.
  (canal as BroadcastChannel & { unref?: () => void }).unref?.();
  return canal;
}
const diffuser = (m: MessageCanal) => leCanal()?.postMessage(m);

export const surChangement = (fn: () => void) => {
  leCanal();
  bus.addEventListener('change', fn);
  return () => bus.removeEventListener('change', fn);
};
/** Réservation en ligne créée dans un autre onglet (le module intégré au site du resto). */
export const surNouvelleReservation = (fn: (r: Reservation) => void) => {
  leCanal();
  nouvelles.add(fn);
  return () => void nouvelles.delete(fn);
};
const signaler = () => {
  bus.dispatchEvent(new Event('change'));
  diffuser({ type: 'change' });
};

// ─── Implémentation locale (IndexedDB) ───
export function servicesLocaux(db: () => Promise<DB> = () => ouvrirDB()): Services {
  return {
    stock: {
      async lister() {
        const all = await (await db()).getAll('produits');
        return all.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      },
      async ajuster(id, quantite) {
        const d = await db();
        const p = await d.get('produits', id);
        if (!p) throw new Error('Produit introuvable');
        await d.put('produits', { ...p, quantite: Math.max(0, Math.round(quantite * 100) / 100) });
        signaler();
      },
    },
    equipe: {
      async employes() {
        return (await db()).getAll('employes');
      },
      async creneauxSemaine(jour) {
        const d = await db();
        const lundi = lundiDe(jour);
        const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
        const parJour = await Promise.all(jours.map((j) => d.getAllFromIndex('creneaux', 'jour', j)));
        return parJour.flat().sort((a, b) => a.debut.localeCompare(b.debut));
      },
      async pointagesDuJour(jour) {
        return (await db()).getAllFromIndex('pointages', 'jour', jour);
      },
      async pointerArrivee(employeId, maintenant = new Date()) {
        const d = await db();
        const jour = jourDe(maintenant);
        const id = `pt-${employeId}-${jour}`;
        if (await d.get('pointages', id)) return;
        await d.put('pointages', { id, employeId, jour, arrivee: maintenant.toISOString() });
        signaler();
      },
      async pointerDepart(employeId, maintenant = new Date()) {
        const d = await db();
        const id = `pt-${employeId}-${jourDe(maintenant)}`;
        const p = await d.get('pointages', id);
        if (!p || p.depart) return;
        await d.put('pointages', { ...p, depart: maintenant.toISOString() });
        signaler();
      },
    },
    reception: {
      async duJour(jour) {
        const l = await (await db()).getAllFromIndex('livraisons', 'jour', jour);
        return l.sort((a, b) => a.heurePrevue.localeCompare(b.heurePrevue));
      },
      async aVenir(jour) {
        const all = await (await db()).getAll('livraisons');
        return all.filter((l) => l.jour > jour).sort((a, b) => (a.jour + a.heurePrevue).localeCompare(b.jour + b.heurePrevue));
      },
      async obtenir(id) {
        return (await db()).get('livraisons', id);
      },
      async valider(id, lignes, recuPar, maintenant = new Date()) {
        const d = await db();
        const tx = d.transaction(['livraisons', 'produits'], 'readwrite');
        const l = await tx.objectStore('livraisons').get(id);
        if (!l) throw new Error('Livraison introuvable');
        if (l.statut === 'controlee') throw new Error('Livraison déjà contrôlée');
        for (const ligne of lignes) {
          if (!ligne.conforme || !ligne.recu) continue;
          const p = await tx.objectStore('produits').get(ligne.produitId);
          if (p) await tx.objectStore('produits').put({ ...p, quantite: Math.round((p.quantite + ligne.recu) * 100) / 100 });
        }
        await tx.objectStore('livraisons').put({ ...l, lignes, recuPar, statut: 'controlee', controleeA: maintenant.toISOString() });
        await tx.done;
        signaler();
      },
    },
    haccp: {
      async points() {
        return (await db()).getAll('points');
      },
      async releves(jour) {
        return (await db()).getAllFromIndex('releves', 'jour', jour);
      },
      async enregistrer(r, maintenant = new Date()) {
        if (r.jour > jourDe(maintenant)) throw new Error('Impossible de saisir un jour futur');
        await (await db()).put('releves', { ...r, id: `${r.pointId}:${r.jour}`, heure: maintenant.toISOString() });
        signaler();
      },
    },
    ventes: {
      async derniersJours(n, jour) {
        const d = await db();
        const jours = Array.from({ length: n }, (_, i) => ajouterJours(jour, i - n + 1));
        const v = await Promise.all(jours.map((j) => d.get('ventes', j)));
        return jours.map((j, i) => v[i] ?? { jour: j, montant: 0, objectif: objectifDu(j) });
      },
      async periode(debut, fin) {
        const d = await db();
        const jours: Jour[] = [];
        for (let j = debut; j <= fin; j = ajouterJours(j, 1)) jours.push(j);
        const v = await Promise.all(jours.map((j) => d.get('ventes', j)));
        return jours.map((j, i) => v[i] ?? { jour: j, montant: 0, objectif: objectifDu(j) });
      },
      async enregistrer(s, maintenant = new Date()) {
        if (s.jour > jourDe(maintenant)) throw new Error('On ne peut pas saisir le CA d\'un jour à venir.');
        const valeurs = [s.midi, s.soir, s.couvertsMidi, s.couvertsSoir];
        if (valeurs.some((n) => !Number.isFinite(n) || n < 0)) throw new Error('Entre des montants positifs ou nuls.');
        const d = await db();
        const avant = await d.get('ventes', s.jour);
        await d.put('ventes', {
          jour: s.jour,
          objectif: avant?.objectif ?? objectifDu(s.jour),
          midi: s.midi,
          soir: s.soir,
          montant: Math.round((s.midi + s.soir) * 100) / 100,
          couvertsMidi: Math.round(s.couvertsMidi),
          couvertsSoir: Math.round(s.couvertsSoir),
          saisiLe: maintenant.toISOString(),
        });
        signaler();
      },
    },
    reservations: {
      async duJour(jour) {
        const rs = await (await db()).getAllFromIndex('reservations', 'jour', jour);
        return rs.sort((a, b) => a.heure.localeCompare(b.heure) || a.creeeLe.localeCompare(b.creeeLe));
      },
      async couvertsParJour(debut, fin) {
        const d = await db();
        const res: Record<Jour, number> = {};
        for (let j = debut; j <= fin; j = ajouterJours(j, 1)) {
          const rs = await d.getAllFromIndex('reservations', 'jour', j);
          res[j] = rs.filter((r) => r.statut !== 'annulee').reduce((s, r) => s + r.personnes, 0);
        }
        return res;
      },
      async disponibilites(jour, personnes, origine, maintenant = new Date()) {
        const rs = await (await db()).getAllFromIndex('reservations', 'jour', jour);
        return creneauxDisponibles(jour, personnes, rs, maintenant, origine);
      },
      async reserver(dem, maintenant = new Date()) {
        const tx = (await db()).transaction('reservations', 'readwrite');
        const existantes = await tx.store.index('jour').getAll(dem.jour);
        const erreur = verifierDemande(dem, existantes, maintenant);
        if (erreur) {
          tx.abort();
          await tx.done.catch(() => undefined);
          throw new Error(erreur);
        }
        const note = dem.note?.trim();
        const r: Reservation = {
          id: `r-${crypto.randomUUID()}`,
          jour: dem.jour,
          heure: dem.heure,
          service: serviceDe(dem.heure)!,
          personnes: dem.personnes,
          nom: dem.nom.trim(),
          telephone: normaliserTelephone(dem.telephone),
          ...(note ? { note } : {}),
          statut: 'confirmee',
          origine: dem.origine,
          creeeLe: maintenant.toISOString(),
        };
        await tx.store.put(r);
        await tx.done;
        bus.dispatchEvent(new Event('change'));
        diffuser(r.origine === 'en-ligne' ? { type: 'reservation', reservation: r } : { type: 'change' });
        return r;
      },
      async changerStatut(id, statut) {
        const d = await db();
        const r = await d.get('reservations', id);
        if (!r) throw new Error('Réservation introuvable');
        await d.put('reservations', { ...r, statut });
        signaler();
      },
      async marquerVues(ids, maintenant = new Date()) {
        if (!ids.length) return;
        const tx = (await db()).transaction('reservations', 'readwrite');
        for (const id of ids) {
          const r = await tx.store.get(id);
          if (r && !r.vueLe) await tx.store.put({ ...r, vueLe: maintenant.toISOString() });
        }
        await tx.done;
        signaler();
      },
    },
  };
}

function objectifDu(jour: Jour): number {
  return OBJECTIFS_SEMAINE[(dateDe(jour).getDay() + 6) % 7] ?? 3000;
}

export const services: Services = servicesLocaux();

export { dateDe };
