/**
 * Données de démonstration, regroupées ici et nulle part ailleurs.
 * Les dates sont calculées à partir d'aujourd'hui pour que la démo reste vivante.
 * Aucun nom de client réel.
 */
import { ajouterJours, dateDe, jourDe, lundiDe } from './rules';
import { creneauxDuService, SERVICES } from './reservations';
import type { Article, Creneau, Employe, Livraison, PointControle, Pointage, PosteProduction, Produit, Releve, Reservation, TableSalle, VenteJour } from './schemas';

export const ETABLISSEMENT = { nom: 'Le Comptoir', initiales: 'LC' };

export function genererDemo(maintenant: Date) {
  const auj = jourDe(maintenant);
  const j = (n: number) => ajouterJours(auj, n);

  const produits: Produit[] = [
    { id: 'p-creme', nom: 'Crème liquide 35 %', zone: 'chambre-froide', unite: 'L', quantite: 1, seuil: 3, prixAchat: 4.2, dlc: j(6), fournisseur: 'Primeur du marché' },
    { id: 'p-beurre', nom: 'Beurre doux', zone: 'chambre-froide', unite: 'kg', quantite: 0.5, seuil: 2, prixAchat: 9.8, dlc: j(20), fournisseur: 'Primeur du marché' },
    { id: 'p-boeuf', nom: 'Filet de bœuf', zone: 'chambre-froide', unite: 'kg', quantite: 4.2, seuil: 2, prixAchat: 38, dlc: j(3), fournisseur: 'Maison Delorme (viandes)' },
    { id: 'p-saumon', nom: 'Saumon frais', zone: 'chambre-froide', unite: 'kg', quantite: 3, seuil: 1.5, prixAchat: 24, dlc: j(1), fournisseur: 'Marée du port' },
    { id: 'p-mozza', nom: 'Mozzarella di bufala', zone: 'chambre-froide', unite: 'pièce', quantite: 24, seuil: 10, prixAchat: 1.9, dlc: j(7), fournisseur: 'Primeur du marché' },
    { id: 'p-oeufs', nom: 'Œufs plein air', zone: 'chambre-froide', unite: 'pièce', quantite: 90, seuil: 60, prixAchat: 0.32, dlc: j(14), fournisseur: 'Primeur du marché' },
    { id: 'p-farine', nom: 'Farine T55', zone: 'sec', unite: 'kg', quantite: 18, seuil: 10, prixAchat: 0.9, fournisseur: 'Épicerie fine' },
    { id: 'p-huile', nom: 'Huile d\'olive', zone: 'sec', unite: 'L', quantite: 6, seuil: 5, prixAchat: 8.5, fournisseur: 'Épicerie fine' },
    { id: 'p-riz', nom: 'Riz arborio', zone: 'sec', unite: 'kg', quantite: 3, seuil: 4, prixAchat: 3.4, fournisseur: 'Épicerie fine' },
    { id: 'p-frites', nom: 'Frites 9 mm', zone: 'surgele', unite: 'kg', quantite: 22, seuil: 10, prixAchat: 2.1, fournisseur: 'Froid express' },
    { id: 'p-glace', nom: 'Glace vanille', zone: 'surgele', unite: 'L', quantite: 5, seuil: 3, prixAchat: 6.4, fournisseur: 'Froid express' },
    { id: 'p-eau', nom: 'Eau pétillante 1 L', zone: 'boissons', unite: 'pièce', quantite: 36, seuil: 24, prixAchat: 0.7, fournisseur: 'Cave & boissons' },
    { id: 'p-vin', nom: 'Côtes-du-Rhône rouge', zone: 'boissons', unite: 'pièce', quantite: 14, seuil: 12, prixAchat: 7.5, fournisseur: 'Cave & boissons' },
  ];

  const employes: Employe[] = [
    { id: 'e-camille', prenom: 'Camille', poste: 'Cuisine' },
    { id: 'e-yanis', prenom: 'Yanis', poste: 'Salle' },
    { id: 'e-ines', prenom: 'Inès', poste: 'Cuisine' },
    { id: 'e-lucas', prenom: 'Lucas', poste: 'Plonge' },
    { id: 'e-sarah', prenom: 'Sarah', poste: 'Salle' },
    { id: 'e-malik', prenom: 'Malik', poste: 'Gérance' },
  ];

  // Semaine type, du lundi au dimanche.
  const lundi = lundiDe(auj);
  const modele: Array<[string, string, string, Employe['poste'], number[]]> = [
    ['e-camille', '09:00', '15:00', 'Cuisine', [0, 1, 2, 3, 4]],
    ['e-yanis', '11:00', '15:00', 'Salle', [0, 1, 2, 3, 4, 5]],
    ['e-ines', '17:00', '23:00', 'Cuisine', [1, 2, 3, 4, 5]],
    ['e-lucas', '18:00', '23:30', 'Plonge', [2, 3, 4, 5, 6]],
    ['e-sarah', '18:00', '23:00', 'Salle', [0, 2, 3, 4, 5, 6]],
    ['e-malik', '10:00', '19:00', 'Gérance', [0, 1, 2, 3, 4]],
  ];
  const creneaux: Creneau[] = [];
  for (const [employeId, debut, fin, poste, jours] of modele) {
    for (const d of jours) {
      const jour = ajouterJours(lundi, d);
      creneaux.push({ id: `c-${employeId}-${jour}`, employeId, jour, debut, fin, poste });
    }
  }

  // Pointages du jour pour les créneaux déjà commencés (sauf un retard, pour la démo).
  const pointages: Pointage[] = [];
  for (const c of creneaux.filter((c) => c.jour === auj)) {
    const [h, m] = c.debut.split(':').map(Number) as [number, number];
    const debut = new Date(maintenant); debut.setHours(h, m, 0, 0);
    if (debut.getTime() > maintenant.getTime()) continue;
    if (c.employeId === 'e-ines') continue; // retard de démonstration
    const arrivee = new Date(debut.getTime() - 4 * 60_000);
    pointages.push({ id: `pt-${c.employeId}-${auj}`, employeId: c.employeId, jour: auj, arrivee: arrivee.toISOString() });
  }

  const livraisons: Livraison[] = [
    {
      id: 'l-primeur', fournisseur: 'Primeur du marché', jour: auj, heurePrevue: '15:30', statut: 'attendue',
      lignes: [
        { produitId: 'p-creme', nom: 'Crème liquide 35 %', unite: 'L', attendu: 6 },
        { produitId: 'p-beurre', nom: 'Beurre doux', unite: 'kg', attendu: 3 },
        { produitId: 'p-oeufs', nom: 'Œufs plein air', unite: 'pièce', attendu: 60 },
        { produitId: 'p-mozza', nom: 'Mozzarella di bufala', unite: 'pièce', attendu: 12 },
      ],
    },
    {
      id: 'l-epicerie', fournisseur: 'Épicerie fine', jour: auj, heurePrevue: '10:00', statut: 'controlee', recuPar: 'e-malik',
      controleeA: new Date(maintenant.getTime() - 3 * 3_600_000).toISOString(),
      lignes: [
        { produitId: 'p-huile', nom: 'Huile d\'olive', unite: 'L', attendu: 6, recu: 6, conforme: true },
        { produitId: 'p-farine', nom: 'Farine T55', unite: 'kg', attendu: 10, recu: 10, conforme: true },
      ],
    },
    {
      id: 'l-boissons', fournisseur: 'Cave & boissons', jour: j(1), heurePrevue: '09:30', statut: 'attendue',
      lignes: [
        { produitId: 'p-eau', nom: 'Eau pétillante 1 L', unite: 'pièce', attendu: 48 },
        { produitId: 'p-vin', nom: 'Côtes-du-Rhône rouge', unite: 'pièce', attendu: 24 },
      ],
    },
  ];

  const points: PointControle[] = [
    { id: 'h-cf1', libelle: 'Chambre froide positive', zone: 'Cuisine', type: 'temperature', min: 0, max: 4, moment: 'ouverture' },
    { id: 'h-cf2', libelle: 'Frigo du passe', zone: 'Cuisine', type: 'temperature', min: 0, max: 4, moment: 'ouverture' },
    { id: 'h-cg', libelle: 'Congélateur', zone: 'Réserve', type: 'temperature', max: -18, moment: 'ouverture' },
    { id: 'h-vitrine', libelle: 'Vitrine desserts', zone: 'Salle', type: 'temperature', min: 0, max: 4, moment: 'service' },
    { id: 'h-plan', libelle: 'Plans de travail désinfectés', zone: 'Cuisine', type: 'tache', moment: 'service' },
    { id: 'h-huile', libelle: 'Contrôle huile de friture', zone: 'Cuisine', type: 'tache', moment: 'service' },
    { id: 'h-sol', libelle: 'Sols lavés', zone: 'Cuisine', type: 'tache', moment: 'fermeture' },
    { id: 'h-poub', libelle: 'Poubelles sorties et lavées', zone: 'Extérieur', type: 'tache', moment: 'fermeture' },
  ];

  const releves: Releve[] = [];
  const hier = j(-1);
  for (const p of points) {
    releves.push({ id: `${p.id}:${hier}`, pointId: p.id, jour: hier, fait: true, par: 'e-camille', heure: new Date(maintenant.getTime() - 86_400_000).toISOString(), ...(p.type === 'temperature' ? { valeur: p.max === -18 ? -21 : 3 } : {}) });
  }
  const matin = new Date(maintenant); matin.setHours(9, 12, 0, 0);
  if (maintenant.getHours() >= 9) {
    releves.push({ id: `h-cf1:${auj}`, pointId: 'h-cf1', jour: auj, valeur: 3, fait: true, par: 'e-camille', heure: matin.toISOString() });
    releves.push({ id: `h-cg:${auj}`, pointId: 'h-cg', jour: auj, valeur: -20, fait: true, par: 'e-camille', heure: matin.toISOString() });
  }

  const ventes = genererVentes(maintenant);
  const reservations = [...genererHistorique(maintenant), ...genererReservations(maintenant)];

  return { produits, employes, creneaux, pointages, livraisons, points, releves, ventes, reservations };
}

/** Objectif de CA par jour de la semaine (lundi = 0). */
export const OBJECTIFS_SEMAINE = [2200, 2400, 2600, 2900, 3600, 4000, 2800];

/** Petit bruit déterministe tiré de la date, pour une démo stable d'un chargement à l'autre. */
function bruit(jour: string): number {
  let h = 2166136261;
  for (const c of jour) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000; // 0..1
}

/** Ventes de démo sur ~13 mois : midi/soir, couverts, journée en cours partielle. */
export function genererVentes(maintenant: Date, nbJours = 400): VenteJour[] {
  const auj = jourDe(maintenant);
  const ventes: VenteJour[] = [];
  for (let i = nbJours - 1; i >= 0; i--) {
    const jour = ajouterJours(auj, -i);
    const dow = (new Date(`${jour}T12:00:00`).getDay() + 6) % 7;
    const objectif = OBJECTIFS_SEMAINE[dow] ?? 3000;
    const saison = 1 + 0.12 * Math.sin(((new Date(`${jour}T12:00:00`).getMonth() + 1) / 12) * 2 * Math.PI);
    const plein = objectif * saison * (0.78 + 0.4 * bruit(jour));
    let midi = Math.round(plein * (0.42 + 0.08 * bruit(`m${jour}`)));
    let soir = Math.round(plein - midi);
    if (i === 0) {
      const h = maintenant.getHours();
      if (h < 12) { midi = 0; soir = 0; }
      else if (h < 15) { midi = Math.round(midi * ((h - 11) / 4)); soir = 0; }
      else if (h < 19) { soir = 0; }
      else if (h < 23) { soir = Math.round(soir * ((h - 18) / 5)); }
    }
    const ticketMidi = 24 + 6 * bruit(`tm${jour}`);
    const ticketSoir = 33 + 9 * bruit(`ts${jour}`);
    ventes.push({
      jour,
      montant: midi + soir,
      objectif,
      midi,
      soir,
      couvertsMidi: Math.round(midi / ticketMidi),
      couvertsSoir: Math.round(soir / ticketSoir),
    });
  }
  return ventes;
}

const NOMS_CLIENTS = ['Martin', 'Bernard', 'Lefèvre', 'Garnier', 'Rousseau', 'Faure', 'Mercier', 'Blanchard', 'Gauthier', 'Perrin', 'Morel', 'Chevalier', 'Roux', 'Fontaine'];
const NOTES = ['Allergie fruits à coque', 'Anniversaire', 'Poussette', 'Table au calme si possible'];

/**
 * Coordonnées de démo d'un client, toujours les mêmes pour un même nom (pour que la fiche client
 * retrouve ses visites) : numéro inventé, e-mail @example.com pour environ un client sur deux.
 */
export function contactDemo(nom: string, depuis: Date) {
  const i = NOMS_CLIENTS.indexOf(nom);
  const email = bruit(`e${nom}`) < 0.55 ? `${nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}@example.com` : undefined;
  return {
    telephone: `061000${String(i + 10).padStart(4, '0')}`,
    ...(email ? { email } : {}),
    ...(email && bruit(`c${nom}`) < 0.7 ? { consentementLe: new Date(depuis.getTime() - 40 * 86_400_000).toISOString() } : {}),
  };
}

/** Ancienne réservation de démo (identifiant r-demo-, nom de démo) : rattachée au numéro du client de démo ; sinon null. */
export function rattacherDemo(r: Reservation): Reservation | null {
  if (!r.id.startsWith('r-demo-') || r.id.startsWith('r-demo-h-') || !NOMS_CLIENTS.includes(r.nom)) return null;
  const contact = contactDemo(r.nom, new Date(r.creeeLe));
  if (r.telephone === contact.telephone) return null;
  const { email: _e, consentementLe: _c, ...reste } = r;
  return { ...reste, ...contact };
}

/** Réservations de démo d'aujourd'hui à J+6 : noms inventés, déjà vues, sous 70 % de la capacité. */
export function genererReservations(maintenant: Date): Reservation[] {
  const auj = jourDe(maintenant);
  const reservations: Reservation[] = [];
  let k = 0;
  for (let i = 0; i < 7; i++) {
    const jour = ajouterJours(auj, i);
    for (const service of SERVICES) {
      const heures = creneauxDuService(service);
      const nb = 3 + Math.floor(bruit(`n${service}${jour}`) * 4); // 3 à 6
      for (let x = 0; x < nb; x++) {
        const graine = `${jour}${service}${x}`;
        const heure = heures[Math.floor(bruit(`h${graine}`) * heures.length)]!;
        // Terminée si le repas est fini (1 h 45 après l'heure) ; sinon encore attendue.
        const passee = dateDe(jour, heure).getTime() + 105 * 60_000 < maintenant.getTime();
        const note = bruit(`no${graine}`) < 0.2 ? NOTES[Math.floor(bruit(`nt${graine}`) * NOTES.length)] : undefined;
        k++;
        const nom = NOMS_CLIENTS[k % NOMS_CLIENTS.length]!;
        reservations.push({
          id: `r-demo-${jour}-${service}-${x}`,
          jour,
          heure,
          service,
          personnes: 2 + Math.floor(bruit(`p${graine}`) * 3), // 2 à 4
          nom,
          ...contactDemo(nom, maintenant),
          ...(note ? { note } : {}),
          statut: passee ? 'terminee' : 'confirmee',
          origine: bruit(`o${graine}`) < 0.6 ? 'en-ligne' : 'telephone',
          creeeLe: new Date(maintenant.getTime() - (i + 2) * 86_400_000).toISOString(),
          vueLe: new Date(maintenant.getTime() - (i + 1) * 86_400_000).toISOString(),
        });
      }
    }
  }
  return reservations;
}

/**
 * Quatre semaines de réservations passées, pour que la fiche client ait des habitués à montrer :
 * les premiers noms reviennent plus souvent ; environ 8 % de no-shows.
 */
export function genererHistorique(maintenant: Date): Reservation[] {
  const auj = jourDe(maintenant);
  const historique: Reservation[] = [];
  for (let i = 1; i <= 28; i++) {
    const jour = ajouterJours(auj, -i);
    for (const service of SERVICES) {
      const heures = creneauxDuService(service);
      const nb = 1 + Math.floor(bruit(`hn${service}${jour}`) * 2); // 1 ou 2
      for (let x = 0; x < nb; x++) {
        const graine = `h${jour}${service}${x}`;
        const nom = NOMS_CLIENTS[Math.floor(bruit(`nm${graine}`) ** 2 * NOMS_CLIENTS.length)]!;
        const creee = new Date(dateDe(jour, '10:00').getTime() - 3 * 86_400_000).toISOString();
        historique.push({
          id: `r-demo-h-${jour}-${service}-${x}`,
          jour,
          heure: heures[Math.floor(bruit(`hh${graine}`) * heures.length)]!,
          service,
          personnes: 2 + Math.floor(bruit(`hp${graine}`) * 3),
          nom,
          ...contactDemo(nom, maintenant),
          statut: bruit(`hs${graine}`) < 0.08 ? 'absente' : 'terminee',
          origine: bruit(`ho${graine}`) < 0.6 ? 'en-ligne' : 'telephone',
          creeeLe: creee,
          vueLe: creee,
        });
      }
    }
  }
  return historique;
}

// ─── Carte et plan de salle ───
/** Poste de production hérité de la catégorie (surchargeable article par article). */
export const POSTE_PAR_CATEGORIE: Record<string, PosteProduction> = { Entrées: 'cuisine', Plats: 'cuisine', Desserts: 'cuisine', Boissons: 'bar' };
export const CATEGORIES = ['Entrées', 'Plats', 'Desserts', 'Boissons'];

const CUISSON = { libelle: 'Cuisson', choix: ['Bleu', 'Saignant', 'À point', 'Bien cuit'] };

function article(id: string, nom: string, categorie: string, prix: number, recette: Article['recette'], extra: Partial<Article> = {}): Article {
  return { id, nom, categorie, prix, poste: POSTE_PAR_CATEGORIE[categorie] ?? 'cuisine', recette, tva: 0.1, ...extra };
}

export function genererCarte(): Article[] {
  return [
    article('a-mozza', 'Mozzarella di bufala', 'Entrées', 9.5, [{ produitId: 'p-mozza', quantite: 1 }, { produitId: 'p-huile', quantite: 0.02 }], { allergenes: ['lait'] }),
    article('a-cocotte', 'Œufs cocotte à la crème', 'Entrées', 8.5, [{ produitId: 'p-oeufs', quantite: 2 }, { produitId: 'p-creme', quantite: 0.05 }], { allergenes: ['œufs', 'lait'] }),
    article('a-tartare', 'Tartare de bœuf, frites', 'Plats', 19.5, [{ produitId: 'p-boeuf', quantite: 0.18 }, { produitId: 'p-oeufs', quantite: 1 }, { produitId: 'p-frites', quantite: 0.2 }], { allergenes: ['œufs'] }),
    article('a-filet', 'Filet de bœuf, frites', 'Plats', 27, [{ produitId: 'p-boeuf', quantite: 0.2 }, { produitId: 'p-frites', quantite: 0.2 }, { produitId: 'p-beurre', quantite: 0.02 }], { options: CUISSON, allergenes: ['lait'] }),
    article('a-saumon', 'Pavé de saumon, beurre blanc', 'Plats', 22, [{ produitId: 'p-saumon', quantite: 0.18 }, { produitId: 'p-beurre', quantite: 0.03 }, { produitId: 'p-creme', quantite: 0.03 }], { options: { libelle: 'Cuisson', choix: ['Mi-cuit', 'Bien cuit'] }, allergenes: ['poisson', 'lait'] }),
    article('a-risotto', 'Risotto crémeux', 'Plats', 17, [{ produitId: 'p-riz', quantite: 0.08 }, { produitId: 'p-creme', quantite: 0.05 }, { produitId: 'p-beurre', quantite: 0.02 }], { allergenes: ['lait'] }),
    article('a-omelette', 'Omelette au beurre', 'Plats', 12, [{ produitId: 'p-oeufs', quantite: 3 }, { produitId: 'p-beurre', quantite: 0.02 }], { allergenes: ['œufs', 'lait'] }),
    article('a-glace', 'Coupe glace vanille', 'Desserts', 7, [{ produitId: 'p-glace', quantite: 0.15 }], { allergenes: ['lait'] }),
    article('a-crepe', 'Crêpe au beurre', 'Desserts', 7.5, [{ produitId: 'p-farine', quantite: 0.06 }, { produitId: 'p-oeufs', quantite: 1 }, { produitId: 'p-beurre', quantite: 0.02 }], { allergenes: ['gluten', 'œufs', 'lait'] }),
    article('a-eau', 'Eau pétillante 1 L', 'Boissons', 5, [{ produitId: 'p-eau', quantite: 1 }]),
    article('a-verre', 'Verre de Côtes-du-Rhône', 'Boissons', 5.5, [{ produitId: 'p-vin', quantite: 0.2 }], { tva: 0.2 }),
    article('a-bouteille', 'Bouteille de Côtes-du-Rhône', 'Boissons', 26, [{ produitId: 'p-vin', quantite: 1 }], { tva: 0.2 }),
  ];
}

export function genererTables(): TableSalle[] {
  const places = [2, 2, 4, 4, 4, 6, 2, 8];
  return places.map((p, i) => ({ id: `t-${i + 1}`, nom: `Table ${i + 1}`, places: p }));
}
