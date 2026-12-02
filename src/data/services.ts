/**
 * Couche service. Les écrans ne parlent qu'à `services` : pour brancher Supabase,
 * on écrit une autre implémentation de `Services` sans toucher aux composants.
 */
import { ouvrirDB, type DB } from './db';
import { creneauxDisponibles, ERREURS_SERVICE, LIBELLES_STATUT, normaliserEmail, normaliserReservation, normaliserTelephone, serviceDe, serviceEnCours, transitionOk, verifierDemande } from './reservations';
import { capacite, ERREURS_PLAN, tablesLibresPour } from './plan';
import { CLIENT_SUPPRIME, ERREUR_CLIENT_A_VENIR, fichesClients, statsClients, type FicheClient, type StatsClient } from './clients';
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
import { dateDe, jourDe, lundiDe, ajouterJours, vagueParDefaut } from './rules';
import type { Article, Commande, IngredientRecette, LigneCommande, MotifPerte, MouvementStock, PosteProduction, TableSalle, Vague } from './schemas';
import { OBJECTIFS_SEMAINE } from './seed';
import { appliquerMouvement, arrondi3, type TxJournal } from './journal';
import { MOTIF_COMPTAGE, MOTIFS_PERTE } from './schemas';

export interface StockService {
  lister(): Promise<Produit[]>;
  /** Fixe la quantité (écrase) : écrit un mouvement `ajustement`. */
  ajuster(id: Id, quantite: number, maintenant?: Date): Promise<void>;
  /** Comptage physique : ajuste au réel, date le comptage, renvoie l'écart avec le stock théorique. */
  compter(produitId: Id, quantiteComptee: number, maintenant?: Date): Promise<ResultatComptage>;
  /** Perte déclarée (casse, DLC, repas du personnel…) : mouvement `perte` négatif. */
  declarerPerte(produitId: Id, quantite: number, motif: MotifPerte, maintenant?: Date): Promise<MouvementStock>;
  /** Derniers mouvements d'un produit, du plus récent au plus ancien. */
  mouvements(produitId: Id, limite?: number): Promise<MouvementStock[]>;
  /** Tous les mouvements dont le jour est dans [debut, fin], du plus récent au plus ancien. */
  mouvementsPeriode(debut: Jour, fin: Jour): Promise<MouvementStock[]>;
}
export interface ResultatComptage {
  theorique: number;
  compte: number;
  /** compte − théorique (négatif = manque). */
  ecart: number;
  /** Écart valorisé au prix d'achat, € HT. */
  ecartEuros: number;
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
  /** Fait avancer la réservation (transitions du service) ; date l'étape et la note dans l'historique. */
  changerStatut(id: Id, statut: StatutReservation, options?: { motif?: string }, maintenant?: Date): Promise<void>;
  /**
   * Correction (bouton « Annuler » de la notification) : remet `vers`, même depuis un statut final,
   * seulement si la réservation est toujours `depuis` (sinon elle a changé entre-temps : refus).
   */
  revenir(id: Id, depuis: StatutReservation, vers: StatutReservation, maintenant?: Date): Promise<void>;
  /** Pose la réservation sur une ou plusieurs tables ([] : l'en retire). Revérifie places et chevauchements à l'écriture. */
  placer(id: Id, tableIds: Id[], maintenant?: Date): Promise<void>;
  /** Client sans réservation, installé tout de suite sur une table libre, pendant un service. */
  passage(p: { personnes: number; nom?: string; tableId: Id }, maintenant?: Date): Promise<Reservation>;
  marquerVues(ids: Id[], maintenant?: Date): Promise<void>;
  /** Réservations en ligne à venir, non annulées, que l'équipe n'a pas encore vues (pastille de l'onglet). */
  nombreNonVues(maintenant?: Date): Promise<number>;
}
export interface ClientsService {
  /** Toutes les fiches, la plus récemment venue d'abord. */
  tous(maintenant?: Date): Promise<FicheClient[]>;
  fiche(telephone: string, maintenant?: Date): Promise<FicheClient | null>;
  /** Visites et no-shows par téléphone (pour les cartes de réservation). */
  stats(): Promise<Record<string, StatsClient>>;
  /** Notes de l'équipe ; vides = effacées. */
  enregistrerNotes(telephone: string, notes: string, maintenant?: Date): Promise<void>;
  /** Retrait explicite de l'accord aux nouvelles par e-mail (un nouvel accord donné ensuite le rétablit). */
  retirerConsentement(telephone: string, maintenant?: Date): Promise<void>;
  /** Droit à l'effacement : anonymise ses réservations et efface ses notes. Refusé s'il a une réservation à venir. */
  supprimer(telephone: string, maintenant?: Date): Promise<void>;
}

export interface CarteService {
  articles(): Promise<Article[]>;
  tables(): Promise<TableSalle[]>;
}

export interface NouvelleLigne {
  articleId: Id;
  quantite: number;
  vague?: Vague;
  note?: string;
  allergie?: string;
  options?: string;
}
export type ModifLigne = Partial<Pick<LigneCommande, 'quantite' | 'vague' | 'note' | 'allergie' | 'options'>>;

/** Ticket d'un poste (bar ou cuisine) : les lignes d'une table qui concernent ce poste. */
export interface TicketPoste {
  commandeId: Id;
  tableId: Id;
  tableNom: string;
  couverts: number;
  depuis: string; // ISO : plus ancien envoi parmi les lignes du ticket
  lignes: LigneCommande[];
}

export interface CommandeService {
  ouvertes(): Promise<Commande[]>;
  deTable(tableId: Id): Promise<Commande | undefined>;
  /** Ouvre la commande d'une table ; si elle est déjà ouverte, la renvoie telle quelle. */
  ouvrir(tableId: Id, couverts: number, maintenant?: Date): Promise<Commande>;
  ajouterLigne(commandeId: Id, l: NouvelleLigne, maintenant?: Date): Promise<LigneCommande>;
  modifierBrouillon(commandeId: Id, ligneId: Id, patch: ModifLigne): Promise<void>;
  supprimerBrouillon(commandeId: Id, ligneId: Id): Promise<void>;
  /** Envoie les lignes brouillon (toutes, ou d'une ou plusieurs vagues) et décrémente le stock. Renvoie le nombre de lignes envoyées. Idempotent. */
  envoyer(commandeId: Id, vague?: Vague | Vague[], maintenant?: Date): Promise<number>;
  /** Fait avancer une ligne : en-preparation, prete ou servie. */
  avancer(commandeId: Id, ligneId: Id, vers: 'en-preparation' | 'prete' | 'servie', maintenant?: Date): Promise<void>;
  /** Passe en servie toutes les lignes prêtes de la table (bar et cuisine). Renvoie le nombre de lignes servies. Idempotent. */
  servirTout(commandeId: Id, maintenant?: Date): Promise<number>;
  /** Annule une ligne. Motif obligatoire dès que la ligne est partie. */
  annuler(commandeId: Id, ligneId: Id, motif: string, maintenant?: Date): Promise<void>;
  /** Libère la table quand plus rien n'est en cours. */
  cloturer(commandeId: Id, maintenant?: Date): Promise<void>;
  ticketsPoste(poste: PosteProduction, maintenant?: Date): Promise<TicketPoste[]>;
}

export interface Services {
  stock: StockService;
  equipe: EquipeService;
  reception: ReceptionService;
  haccp: HaccpService;
  ventes: VentesService;
  reservations: ReservationsService;
  clients: ClientsService;
  carte: CarteService;
  commande: CommandeService;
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

/** Ajoute une ligne à l'historique d'une réservation. */
const noter = (r: Reservation, texte: string, maintenant: Date) => [...(r.historique ?? []), { a: maintenant.toISOString(), texte }];
/** Abandonne la transaction et rejette avec un message affichable. */
async function echouer(tx: { abort: () => void; done: Promise<unknown> }, message: string): Promise<never> {
  tx.abort();
  await tx.done.catch(() => undefined);
  throw new Error(message);
}

// ─── Implémentation locale (IndexedDB) ───
export function servicesLocaux(db: () => Promise<DB> = () => ouvrirDB()): Services {
  return {
    stock: {
      async lister() {
        const all = await (await db()).getAll('produits');
        return all.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      },
      async ajuster(id, quantite, maintenant = new Date()) {
        if (!Number.isFinite(quantite)) throw new Error('Quantité invalide.');
        const d = await db();
        const tx = d.transaction(['produits', 'mouvements'], 'readwrite');
        const p = await tx.objectStore('produits').get(id);
        if (!p) throw new Error('Produit introuvable');
        const cible = Math.max(0, Math.round(quantite * 100) / 100);
        await appliquerMouvement(tx as unknown as TxJournal, { produitId: id, type: 'ajustement', delta: cible - p.quantite, date: maintenant, motif: 'Ajustement manuel' });
        await tx.done;
        signaler();
      },
      async compter(produitId, quantiteComptee, maintenant = new Date()) {
        if (!Number.isFinite(quantiteComptee) || quantiteComptee < 0) throw new Error('Entre une quantité positive ou nulle.');
        const d = await db();
        const tx = d.transaction(['produits', 'mouvements'], 'readwrite');
        const p = await tx.objectStore('produits').get(produitId);
        if (!p) throw new Error('Produit introuvable');
        const compte = Math.round(quantiteComptee * 100) / 100;
        const m = await appliquerMouvement(tx as unknown as TxJournal, { produitId, type: 'ajustement', delta: compte - p.quantite, date: maintenant, motif: MOTIF_COMPTAGE, majProduit: { compteLe: maintenant.toISOString() } });
        await tx.done;
        signaler();
        return { theorique: m.avant, compte: m.apres, ecart: m.quantite, ecartEuros: Math.round(m.quantite * p.prixAchat * 100) / 100 };
      },
      async declarerPerte(produitId, quantite, motif, maintenant = new Date()) {
        if (!Number.isFinite(quantite) || quantite <= 0) throw new Error('Entre une quantité supérieure à 0.');
        if (!(motif in MOTIFS_PERTE)) throw new Error('Motif de perte inconnu.');
        const d = await db();
        const tx = d.transaction(['produits', 'mouvements'], 'readwrite');
        const m = await appliquerMouvement(tx as unknown as TxJournal, { produitId, type: 'perte', delta: -quantite, date: maintenant, motif: MOTIFS_PERTE[motif], categoriePerte: motif, perdu: arrondi3(quantite) });
        await tx.done;
        signaler();
        return m;
      },
      async mouvements(produitId, limite = 20) {
        const m = await (await db()).getAllFromIndex('mouvements', 'produitId', produitId);
        return m.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, limite);
      },
      async mouvementsPeriode(debut, fin) {
        const m = await (await db()).getAll('mouvements');
        return m
          .filter((x) => {
            const j = jourDe(new Date(x.date));
            return j >= debut && j <= fin;
          })
          .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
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
        const tx = d.transaction(['livraisons', 'produits', 'mouvements'], 'readwrite');
        const l = await tx.objectStore('livraisons').get(id);
        if (!l) throw new Error('Livraison introuvable');
        if (l.statut === 'controlee') throw new Error('Livraison déjà contrôlée');
        for (const ligne of lignes) {
          if (!ligne.conforme || !ligne.recu) continue;
          if (!(await tx.objectStore('produits').get(ligne.produitId))) continue;
          await appliquerMouvement(tx as unknown as TxJournal, { produitId: ligne.produitId, type: 'livraison', delta: ligne.recu, date: maintenant, motif: `Livraison ${l.fournisseur}`, refId: l.id });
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
        return rs.map((x) => normaliserReservation(x, new Date())).sort((a, b) => a.heure.localeCompare(b.heure) || a.creeeLe.localeCompare(b.creeeLe));
      },
      async couvertsParJour(debut, fin) {
        const d = await db();
        const res: Record<Jour, number> = {};
        for (let j = debut; j <= fin; j = ajouterJours(j, 1)) {
          const rs = await d.getAllFromIndex('reservations', 'jour', j);
          res[j] = rs.filter((r) => r.statut !== 'annulee' && r.statut !== 'absente').reduce((s, r) => s + r.personnes, 0);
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
        const email = dem.email?.trim() ? normaliserEmail(dem.email) : undefined;
        const r: Reservation = {
          id: `r-${crypto.randomUUID()}`,
          jour: dem.jour,
          heure: dem.heure,
          service: serviceDe(dem.heure)!,
          personnes: dem.personnes,
          nom: dem.nom.trim(),
          telephone: normaliserTelephone(dem.telephone),
          ...(email ? { email } : {}),
          ...(email && dem.consentement ? { consentementLe: maintenant.toISOString() } : {}),
          ...(note ? { note } : {}),
          statut: 'confirmee',
          origine: dem.origine,
          creeeLe: maintenant.toISOString(),
          historique: [{ a: maintenant.toISOString(), texte: 'Réservation créée' }],
        };
        await tx.store.put(r);
        await tx.done;
        bus.dispatchEvent(new Event('change'));
        diffuser(r.origine === 'en-ligne' ? { type: 'reservation', reservation: r } : { type: 'change' });
        return r;
      },
      async changerStatut(id, statut, options = {}, maintenant = new Date()) {
        const tx = (await db()).transaction('reservations', 'readwrite');
        const r = await tx.store.get(id);
        if (!r) return echouer(tx, ERREURS_SERVICE.introuvable);
        if (!transitionOk(r.statut, statut)) return echouer(tx, ERREURS_SERVICE.transition);
        if (statut === 'installee' && !r.tableIds?.length) return echouer(tx, ERREURS_SERVICE.tableRequise);
        const iso = maintenant.toISOString();
        const motif = options.motif?.trim();
        await tx.store.put({
          ...r,
          statut,
          ...(statut === 'arrivee' ? { arriveeLe: iso } : {}),
          ...(statut === 'installee' ? { installeeLe: iso, arriveeLe: r.arriveeLe ?? iso } : {}),
          ...(statut === 'terminee' ? { termineeLe: iso } : {}),
          ...(statut === 'annulee' ? { annuleeLe: iso, ...(motif ? { motifAnnulation: motif } : {}) } : {}),
          historique: noter(r, `État : ${LIBELLES_STATUT[r.statut]} → ${LIBELLES_STATUT[statut]}`, maintenant),
        });
        await tx.done;
        signaler();
      },
      async revenir(id, depuis, statut, maintenant = new Date()) {
        const tx = (await db()).transaction('reservations', 'readwrite');
        const r = await tx.store.get(id);
        if (!r) return echouer(tx, ERREURS_SERVICE.introuvable);
        if (r.statut !== depuis) return echouer(tx, ERREURS_SERVICE.aChange);
        const quitte = { arrivee: 'arriveeLe', installee: 'installeeLe', terminee: 'termineeLe', annulee: 'annuleeLe' } as const;
        const corrige: Reservation = { ...r, statut, historique: noter(r, `Correction : ${LIBELLES_STATUT[r.statut]} → ${LIBELLES_STATUT[statut]}`, maintenant) };
        if (r.statut in quitte) delete corrige[quitte[r.statut as keyof typeof quitte]];
        if (r.statut === 'annulee') delete corrige.motifAnnulation;
        await tx.store.put(corrige);
        await tx.done;
        signaler();
      },
      async placer(id, tableIds, maintenant = new Date()) {
        const tx = (await db()).transaction(['reservations', 'tables'], 'readwrite');
        const store = tx.objectStore('reservations');
        const r = await store.get(id);
        if (!r) return echouer(tx, ERREURS_PLAN.introuvable);
        const tables = await tx.objectStore('tables').getAll();
        const noms = (ids: string[] | undefined) => (ids?.length ? ids.map((t) => tables.find((x) => x.id === t)?.nom ?? t).join(' + ') : '—');
        const ids = [...new Set(tableIds)];
        if (ids.some((t) => !tables.some((x) => x.id === t))) return echouer(tx, ERREURS_PLAN.inconnue);
        if (ids.length) {
          const places = capacite(ids, tables);
          if (places < r.personnes) return echouer(tx, ERREURS_PLAN.capacite(places, r.personnes));
          const libres = tablesLibresPour(r, tables, await store.index('jour').getAll(r.jour)).map((t) => t.id);
          if (ids.some((t) => !libres.includes(t))) return echouer(tx, ERREURS_PLAN.prise);
        }
        const { tableIds: _avant, ...reste } = r;
        await store.put({ ...reste, ...(ids.length ? { tableIds: ids } : {}), historique: noter(r, `Tables : ${noms(r.tableIds)} → ${noms(ids)}`, maintenant) });
        await tx.done;
        signaler();
      },
      async passage(p, maintenant = new Date()) {
        // Daté de l'heure réelle : la table est tenue 1 h 45 à partir de l'arrivée du client.
        const heure = `${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes()).padStart(2, '0')}`;
        const service = serviceEnCours(maintenant);
        if (!service) throw new Error(ERREURS_SERVICE.aucunService);
        if (!Number.isInteger(p.personnes) || p.personnes < 1 || p.personnes > 30) throw new Error('Le nombre de personnes est invalide.');
        const tx = (await db()).transaction(['reservations', 'tables'], 'readwrite');
        const store = tx.objectStore('reservations');
        const table = await tx.objectStore('tables').get(p.tableId);
        if (!table) return echouer(tx, ERREURS_PLAN.inconnue);
        if (table.places < p.personnes) return echouer(tx, ERREURS_PLAN.capacite(table.places, p.personnes));
        const iso = maintenant.toISOString();
        const r: Reservation = {
          id: `r-${crypto.randomUUID()}`,
          jour: jourDe(maintenant),
          heure,
          service,
          personnes: p.personnes,
          nom: p.nom?.trim() || 'Passage',
          telephone: '',
          statut: 'installee',
          origine: 'passage',
          tableIds: [table.id],
          creeeLe: iso,
          vueLe: iso,
          arriveeLe: iso,
          installeeLe: iso,
          historique: [{ a: iso, texte: `Passage installé · ${table.nom}` }],
        };
        if (!tablesLibresPour(r, [table], await store.index('jour').getAll(r.jour)).length) return echouer(tx, ERREURS_PLAN.prise);
        await store.put(r);
        await tx.done;
        signaler();
        return r;
      },
      async nombreNonVues(maintenant = new Date()) {
        const auj = jourDe(maintenant);
        return (await (await db()).getAll('reservations')).filter((r) => r.origine === 'en-ligne' && !r.vueLe && r.jour >= auj && r.statut !== 'annulee').length;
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
    clients: {
      async tous(maintenant = new Date()) {
        const d = await db();
        const [brutes, notes] = await Promise.all([d.getAll('reservations'), d.getAll('clients')]);
        const rs = brutes.map((x) => normaliserReservation(x, maintenant));
        return fichesClients(rs, Object.fromEntries(notes.map((n) => [n.telephone, { notes: n.notes || undefined, retraitLe: n.retraitLe }])), maintenant);
      },
      async fiche(telephone, maintenant = new Date()) {
        const d = await db();
        const tel = normaliserTelephone(telephone);
        const rs = (await d.getAll('reservations')).filter((r) => r.telephone && normaliserTelephone(r.telephone) === tel).map((x) => normaliserReservation(x, maintenant));
        const extra = await d.get('clients', tel);
        return fichesClients(rs, extra ? { [tel]: { notes: extra.notes || undefined, retraitLe: extra.retraitLe } } : {}, maintenant)[0] ?? null;
      },
      async stats() {
        return statsClients((await (await db()).getAll('reservations')).map((x) => normaliserReservation(x, new Date())));
      },
      async enregistrerNotes(telephone, notes, maintenant = new Date()) {
        const d = await db();
        const tel = normaliserTelephone(telephone);
        const texte = notes.trim();
        const avant = await d.get('clients', tel);
        // La fiche garde aussi le retrait de l'accord : on ne l'efface pas avec des notes vides.
        if (texte || avant?.retraitLe) await d.put('clients', { ...avant, telephone: tel, notes: texte, majLe: maintenant.toISOString() });
        else await d.delete('clients', tel);
        signaler();
      },
      async retirerConsentement(telephone, maintenant = new Date()) {
        const d = await db();
        const tel = normaliserTelephone(telephone);
        const avant = await d.get('clients', tel);
        await d.put('clients', { notes: '', ...avant, telephone: tel, retraitLe: maintenant.toISOString(), majLe: maintenant.toISOString() });
        signaler();
      },
      async supprimer(telephone, maintenant = new Date()) {
        const tel = normaliserTelephone(telephone);
        const auj = jourDe(maintenant);
        const tx = (await db()).transaction(['reservations', 'clients'], 'readwrite');
        const siennes = (await tx.objectStore('reservations').getAll()).filter((r) => r.telephone && normaliserTelephone(r.telephone) === tel);
        if (siennes.some((r) => r.statut === 'confirmee' && r.jour >= auj)) {
          tx.abort();
          await tx.done.catch(() => undefined);
          throw new Error(ERREUR_CLIENT_A_VENIR);
        }
        for (const r of siennes) {
          const { email: _e, consentementLe: _c, note: _n, motifAnnulation: _m, ...reste } = r;
          await tx.objectStore('reservations').put({ ...reste, nom: CLIENT_SUPPRIME, telephone: '' });
        }
        await tx.objectStore('clients').delete(tel);
        await tx.done;
        signaler();
      },
    },
    carte: {
      async articles() {
        return (await db()).getAll('articles');
      },
      async tables() {
        const t = await (await db()).getAll('tables');
        return t.sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
      },
    },
    commande: commandeLocale(db),
  };
}

const nouvelId = (prefixe: string) => `${prefixe}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const ACTIVES = ['brouillon', 'envoyee', 'en-preparation', 'prete'];
const SUITE_AUTORISEE = { 'en-preparation': ['envoyee'], prete: ['envoyee', 'en-preparation'], servie: ['prete'] } as const;
/** Une ligne annulée reste visible quelques minutes sur l'écran de production, barrée. */
const VISIBILITE_ANNULEE_MS = 10 * 60_000;

function commandeLocale(db: () => Promise<DB>): CommandeService {
  /** Charge une commande ouverte, applique `fn`, l'enregistre : le tout dans une transaction. */
  async function muter<T>(commandeId: Id, fn: (c: Commande) => T): Promise<T> {
    const d = await db();
    const tx = d.transaction('commandes', 'readwrite');
    const c = await tx.store.get(commandeId);
    if (!c) throw new Error('Commande introuvable');
    if (c.clotureeA) throw new Error('Commande déjà clôturée');
    const r = fn(c);
    await tx.store.put(c);
    await tx.done;
    signaler();
    return r;
  }
  const ligneDe = (c: Commande, id: Id) => {
    const l = c.lignes.find((x) => x.id === id);
    if (!l) throw new Error('Ligne introuvable');
    return l;
  };
  const trace = (c: Commande, par: string, action: string, maintenant: Date) => c.historique.push({ a: maintenant.toISOString(), par, action });
  const nettoyer = (t?: string) => t?.trim() || undefined;

  return {
    async ouvertes() {
      return (await (await db()).getAll('commandes')).filter((c) => !c.clotureeA);
    },
    async deTable(tableId) {
      return (await (await db()).getAll('commandes')).find((c) => c.tableId === tableId && !c.clotureeA);
    },
    async ouvrir(tableId, couverts, maintenant = new Date()) {
      const d = await db();
      const tx = d.transaction(['commandes', 'tables'], 'readwrite');
      if (!(await tx.objectStore('tables').get(tableId))) throw new Error('Table introuvable');
      const existante = (await tx.objectStore('commandes').getAll()).find((c) => c.tableId === tableId && !c.clotureeA);
      if (existante) {
        await tx.done;
        return existante;
      }
      if (!Number.isFinite(couverts) || couverts < 1) throw new Error('Indique au moins un couvert.');
      const c: Commande = {
        id: nouvelId('cmd'),
        tableId,
        couverts: Math.round(couverts),
        ouverteA: maintenant.toISOString(),
        lignes: [],
        historique: [{ a: maintenant.toISOString(), par: 'Salle', action: `Table ouverte, ${Math.round(couverts)} couverts` }],
      };
      await tx.objectStore('commandes').put(c);
      await tx.done;
      signaler();
      return c;
    },
    async ajouterLigne(commandeId, l, maintenant = new Date()) {
      if (!Number.isFinite(l.quantite) || l.quantite < 1) throw new Error('Quantité invalide.');
      const d = await db();
      const art = await d.get('articles', l.articleId);
      if (!art) throw new Error('Article introuvable');
      if (art.options && !l.options) throw new Error(`Choisis : ${art.options.libelle.toLocaleLowerCase('fr')}.`);
      const note = nettoyer(l.note);
      const allergie = nettoyer(l.allergie);
      const ligne: LigneCommande = {
        id: nouvelId('l'),
        articleId: art.id,
        nom: art.nom,
        prix: art.prix,
        quantite: Math.round(l.quantite),
        poste: art.poste,
        vague: l.vague ?? vagueParDefaut(art.categorie),
        statut: 'brouillon',
        creeeA: maintenant.toISOString(),
        ...(note && { note }),
        ...(allergie && { allergie }),
        ...(l.options && { options: l.options }),
      };
      await muter(commandeId, (c) => c.lignes.push(ligne));
      return ligne;
    },
    async modifierBrouillon(commandeId, ligneId, patch) {
      await muter(commandeId, (c) => {
        const l = ligneDe(c, ligneId);
        if (l.statut !== 'brouillon') throw new Error('Seul un brouillon peut être modifié.');
        if (patch.quantite !== undefined) {
          if (!Number.isFinite(patch.quantite) || patch.quantite < 1) throw new Error('Quantité invalide.');
          l.quantite = Math.round(patch.quantite);
        }
        if (patch.vague) l.vague = patch.vague;
        if ('note' in patch) l.note = nettoyer(patch.note);
        if ('allergie' in patch) l.allergie = nettoyer(patch.allergie);
        if ('options' in patch) l.options = patch.options;
      });
    },
    async supprimerBrouillon(commandeId, ligneId) {
      await muter(commandeId, (c) => {
        const l = ligneDe(c, ligneId);
        if (l.statut !== 'brouillon') throw new Error('Seul un brouillon peut être supprimé : annule la ligne avec un motif.');
        c.lignes = c.lignes.filter((x) => x.id !== ligneId);
      });
    },
    async envoyer(commandeId, vague, maintenant = new Date()) {
      const d = await db();
      // Une seule transaction : lignes et stock avancent ensemble, ou pas du tout.
      const tx = d.transaction(['commandes', 'produits', 'articles', 'mouvements'], 'readwrite');
      const c = await tx.objectStore('commandes').get(commandeId);
      if (!c) throw new Error('Commande introuvable');
      if (c.clotureeA) throw new Error('Commande déjà clôturée');
      const vagues = vague === undefined ? undefined : Array.isArray(vague) ? vague : [vague];
      // Seules les lignes encore en brouillon partent : un second appel (double tap) n'a rien à faire.
      const aEnvoyer = c.lignes.filter((l) => l.statut === 'brouillon' && (!vagues || vagues.includes(l.vague)));
      if (aEnvoyer.length === 0) {
        await tx.done;
        return 0;
      }
      for (const l of aEnvoyer) {
        const art = await tx.objectStore('articles').get(l.articleId);
        const consommation: IngredientRecette[] = [];
        for (const ing of art?.recette ?? []) {
          if (!(await tx.objectStore('produits').get(ing.produitId))) continue;
          // appliquerMouvement ramène le retrait à ce que le stock permet (jamais sous 0).
          const m = await appliquerMouvement(tx as unknown as TxJournal, { produitId: ing.produitId, type: 'vente', delta: -arrondi3(ing.quantite * l.quantite), date: maintenant, motif: `Vente : ${l.quantite} ${l.nom}`, refId: l.id });
          consommation.push({ produitId: ing.produitId, quantite: Math.abs(m.quantite) });
        }
        l.statut = 'envoyee';
        l.envoyeeA = maintenant.toISOString();
        l.consommation = consommation;
      }
      trace(c, 'Salle', `Envoi de ${aEnvoyer.length} ligne${aEnvoyer.length > 1 ? 's' : ''} (${aEnvoyer.map((l) => `${l.quantite} ${l.nom}`).join(', ')})`, maintenant);
      await tx.objectStore('commandes').put(c);
      await tx.done;
      signaler();
      return aEnvoyer.length;
    },
    async avancer(commandeId, ligneId, vers, maintenant = new Date()) {
      await muter(commandeId, (c) => {
        const l = ligneDe(c, ligneId);
        if (!(SUITE_AUTORISEE[vers] as readonly string[]).includes(l.statut)) throw new Error('Cette ligne ne peut pas passer à cet état.');
        const iso = maintenant.toISOString();
        l.statut = vers;
        if (vers === 'en-preparation') l.priseEnChargeA = iso;
        if (vers === 'prete') l.preteA = iso;
        if (vers === 'servie') l.servieA = iso;
        const par = vers === 'servie' ? 'Salle' : l.poste === 'bar' ? 'Bar' : 'Cuisine';
        const verbe = { 'en-preparation': 'prend en charge', prete: 'a terminé', servie: 'a servi' }[vers];
        trace(c, par, `${verbe} : ${l.quantite} ${l.nom}`, maintenant);
      });
    },
    async servirTout(commandeId, maintenant = new Date()) {
      let servies = 0;
      await muter(commandeId, (c) => {
        const pretes = c.lignes.filter((l) => l.statut === 'prete');
        if (pretes.length === 0) return;
        const iso = maintenant.toISOString();
        for (const l of pretes) {
          l.statut = 'servie';
          l.servieA = iso;
        }
        servies = pretes.length;
        trace(c, 'Salle', `a tout servi : ${pretes.map((l) => `${l.quantite} ${l.nom}`).join(', ')}`, maintenant);
      });
      return servies;
    },
    async annuler(commandeId, ligneId, motif, maintenant = new Date()) {
      const d = await db();
      const tx = d.transaction(['commandes', 'produits', 'mouvements'], 'readwrite');
      const c = await tx.objectStore('commandes').get(commandeId);
      if (!c) throw new Error('Commande introuvable');
      const l = ligneDe(c, ligneId);
      if (l.statut === 'brouillon') {
        c.lignes = c.lignes.filter((x) => x.id !== ligneId); // jamais parti : aucun impact stock
      } else if (l.statut === 'envoyee' || l.statut === 'en-preparation' || l.statut === 'prete') {
        const raison = motif.trim();
        if (!raison) throw new Error("Le motif d'annulation est obligatoire.");
        l.perte = l.statut !== 'envoyee';
        for (const ing of l.consommation ?? []) {
          if (ing.quantite <= 0) continue;
          if (!l.perte) {
            // Pas encore préparée : on remet exactement ce qui avait été retiré.
            await appliquerMouvement(tx as unknown as TxJournal, { produitId: ing.produitId, type: 'annulation', delta: ing.quantite, date: maintenant, motif: `Annulation : ${raison}`, refId: l.id });
          } else {
            // Déjà préparée : le stock a été retiré à l'envoi, on ne le retire pas une seconde fois.
            // On trace la perte par un mouvement de quantité 0 qui porte la quantité perdue.
            await appliquerMouvement(tx as unknown as TxJournal, { produitId: ing.produitId, type: 'perte', delta: 0, date: maintenant, motif: `Annulation après préparation : ${raison}`, refId: l.id, categoriePerte: 'annulation', perdu: ing.quantite });
          }
        }
        l.statut = 'annulee';
        l.annuleeA = maintenant.toISOString();
        l.motifAnnulation = raison;
        trace(c, 'Salle', `Annulation : ${l.quantite} ${l.nom} (${raison}), ${l.perte ? 'perte, stock non réintégré' : 'stock réintégré'}`, maintenant);
      } else {
        throw new Error('Cette ligne ne peut plus être annulée.');
      }
      await tx.objectStore('commandes').put(c);
      await tx.done;
      signaler();
    },
    async cloturer(commandeId, maintenant = new Date()) {
      await muter(commandeId, (c) => {
        if (c.lignes.some((l) => ACTIVES.includes(l.statut))) throw new Error('Il reste des lignes en cours sur cette table.');
        c.clotureeA = maintenant.toISOString();
        trace(c, 'Salle', 'Table libérée', maintenant);
      });
    },
    async ticketsPoste(poste, maintenant = new Date()) {
      const d = await db();
      const [commandes, tables] = await Promise.all([d.getAll('commandes'), d.getAll('tables')]);
      const tickets: TicketPoste[] = [];
      for (const c of commandes) {
        if (c.clotureeA) continue;
        const lignes = c.lignes.filter((l) => {
          if (l.poste !== poste) return false;
          if (l.statut === 'envoyee' || l.statut === 'en-preparation' || l.statut === 'prete') return true;
          return l.statut === 'annulee' && !!l.envoyeeA && !!l.annuleeA && maintenant.getTime() - new Date(l.annuleeA).getTime() < VISIBILITE_ANNULEE_MS;
        });
        if (lignes.length === 0) continue;
        const envois = lignes.map((l) => l.envoyeeA).filter((x): x is string => !!x).sort();
        tickets.push({
          commandeId: c.id,
          tableId: c.tableId,
          tableNom: tables.find((t) => t.id === c.tableId)?.nom ?? c.tableId,
          couverts: c.couverts,
          depuis: envois[0] ?? c.ouverteA,
          lignes: lignes.sort((a, b) => (a.envoyeeA ?? '').localeCompare(b.envoyeeA ?? '')),
        });
      }
      return tickets.sort((a, b) => a.depuis.localeCompare(b.depuis));
    },
  };
}

function objectifDu(jour: Jour): number {
  return OBJECTIFS_SEMAINE[(dateDe(jour).getDay() + 6) % 7] ?? 3000;
}

export const services: Services = servicesLocaux();

export { dateDe };
