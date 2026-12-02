/**
 * Couche service. Les écrans ne parlent qu'à `services` : pour brancher Supabase,
 * on écrit une autre implémentation de `Services` sans toucher aux composants.
 */
import { ouvrirDB, type DB } from './db';
import { dateDe, jourDe, lundiDe, ajouterJours, vagueParDefaut } from './rules';
import type { Article, Commande, Creneau, Employe, Id, IngredientRecette, Jour, LigneCommande, Livraison, PointControle, Pointage, PosteProduction, Produit, Releve, SaisieCA, TableSalle, Vague, VenteJour } from './schemas';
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
  /** Envoie les lignes brouillon (toutes, ou d'une vague) et décrémente le stock. Renvoie le nombre de lignes envoyées. Idempotent. */
  envoyer(commandeId: Id, vague?: Vague, maintenant?: Date): Promise<number>;
  /** Fait avancer une ligne : en-preparation, prete ou servie. */
  avancer(commandeId: Id, ligneId: Id, vers: 'en-preparation' | 'prete' | 'servie', maintenant?: Date): Promise<void>;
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
  carte: CarteService;
  commande: CommandeService;
}

// ─── Bus de changement : les écrans se rafraîchissent après chaque écriture ───
const bus = new EventTarget();
export const surChangement = (fn: () => void) => {
  bus.addEventListener('change', fn);
  return () => bus.removeEventListener('change', fn);
};
// Synchro entre onglets ouverts sur la même base : un message suffit à relancer les lectures.
const canal = typeof BroadcastChannel !== 'undefined' && typeof window !== 'undefined' ? new BroadcastChannel('evolux-changements') : null;
if (canal) canal.onmessage = () => bus.dispatchEvent(new Event('change'));
const signaler = () => {
  bus.dispatchEvent(new Event('change'));
  canal?.postMessage('change');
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

const arrondi3 = (n: number) => Math.round(n * 1000) / 1000;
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
      const tx = d.transaction(['commandes', 'produits', 'articles'], 'readwrite');
      const c = await tx.objectStore('commandes').get(commandeId);
      if (!c) throw new Error('Commande introuvable');
      if (c.clotureeA) throw new Error('Commande déjà clôturée');
      // Seules les lignes encore en brouillon partent : un second appel (double tap) n'a rien à faire.
      const aEnvoyer = c.lignes.filter((l) => l.statut === 'brouillon' && (!vague || l.vague === vague));
      if (aEnvoyer.length === 0) {
        await tx.done;
        return 0;
      }
      const stock = new Map<Id, Produit>();
      for (const l of aEnvoyer) {
        const art = await tx.objectStore('articles').get(l.articleId);
        const consommation: IngredientRecette[] = [];
        for (const ing of art?.recette ?? []) {
          const p = stock.get(ing.produitId) ?? (await tx.objectStore('produits').get(ing.produitId));
          if (!p) continue;
          const retire = Math.min(p.quantite, arrondi3(ing.quantite * l.quantite)); // jamais sous 0
          stock.set(p.id, { ...p, quantite: arrondi3(p.quantite - retire) });
          consommation.push({ produitId: p.id, quantite: retire });
        }
        l.statut = 'envoyee';
        l.envoyeeA = maintenant.toISOString();
        l.consommation = consommation;
      }
      for (const p of stock.values()) await tx.objectStore('produits').put(p);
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
    async annuler(commandeId, ligneId, motif, maintenant = new Date()) {
      const d = await db();
      const tx = d.transaction(['commandes', 'produits'], 'readwrite');
      const c = await tx.objectStore('commandes').get(commandeId);
      if (!c) throw new Error('Commande introuvable');
      const l = ligneDe(c, ligneId);
      if (l.statut === 'brouillon') {
        c.lignes = c.lignes.filter((x) => x.id !== ligneId); // jamais parti : aucun impact stock
      } else if (l.statut === 'envoyee' || l.statut === 'en-preparation' || l.statut === 'prete') {
        const raison = motif.trim();
        if (!raison) throw new Error("Le motif d'annulation est obligatoire.");
        l.perte = l.statut !== 'envoyee';
        if (!l.perte) {
          // Pas encore préparée : on remet exactement ce qui avait été retiré.
          for (const ing of l.consommation ?? []) {
            const p = await tx.objectStore('produits').get(ing.produitId);
            if (p) await tx.objectStore('produits').put({ ...p, quantite: arrondi3(p.quantite + ing.quantite) });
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
