# Réservations en ligne (démo) — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un module de réservation intégrable (script + iframe, à la Zenchef) posé sur un faux site de restaurant, et un onglet Réservations dans l'app Evolux qui reçoit les réservations en direct — le tout sans serveur, démontrable sur https://evolux-ai-test.vercel.app.

**Architecture:** Les réservations vivent en IndexedDB (nouveau magasin, base v2) derrière l'interface `Services`, comme le reste de l'app. Le module est une route publique `/reserver` de l'app, chargée en iframe par `public/widget.js` depuis `public/demo-resto/` (même origine, donc même stockage). Le bus de changement passe par un `BroadcastChannel` pour que les onglets se mettent à jour entre eux.

**Tech Stack:** React 19, TypeScript 5.9, react-router 7, idb 8, Tailwind v4, vite-plugin-pwa 2 (workbox), Vitest 5 + fake-indexeddb, Vercel.

**Spec:** [docs/superpowers/specs/2026-12-02-reservations-design.md](../specs/2026-12-02-reservations-design.md) — à lire avant toute tâche.

## Global Constraints

- Branche `feat/reservations`. Pas de nouvelle dépendance npm.
- Les écrans ne parlent qu'à `services` ([src/data/services.ts](../../../src/data/services.ts)) ; règles pures dans un module sans stockage, testées.
- Textes en français. Module client (`/reserver`, `widget.js`, faux site) : **vouvoiement**. App équipe : **tutoiement**. Messages d'erreur des règles : tournure **impersonnelle** (affichés des deux côtés).
- DA Prune sobre, composants de [src/design/](../../../src/design/) ; le faux site, lui, a un style **différent** d'Evolux et n'imite aucun vrai restaurant.
- Données de démo : noms de clients **inventés**, numéros factices (`06 00 00 00 xx`).
- Ne jamais écrire les identifiants de connexion à l'app dans le dépôt (code, README, tests, commits).
- Règles (constantes) : midi 12:00→13:30, soir 19:00→21:30, pas 30 min ; capacité 40 midi / 60 soir ; en ligne 1 à 8 personnes, d'aujourd'hui à J+30, au moins 60 min avant le créneau ; téléphone jusqu'à 30 personnes, tout jour ≥ aujourd'hui, tout créneau, dépassement de capacité permis avec avertissement.
- Les réservations `annulee` ne comptent pas dans les couverts ; `confirmee`, `venue`, `no-show` comptent.
- Commandes : `npm test`, `npm run typecheck`, `npm run build`, `npm run preview` (http://localhost:4173).
- Après les modifications de code (fin du plan) : `python3 -c "from graphify.watch import _rebuild_code; from pathlib import Path; _rebuild_code(Path('.'))"` (règle du CLAUDE.md).
- Fins de messages de commit : `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Fin de soirée / changement de jour** : à 22:00, plus aucun créneau aujourd'hui en ligne → la journée affiche « Plus de créneau aujourd'hui », demain est entièrement proposé. Test dans la tâche 1.
2. **Formats de téléphone réels** (`+33 6 12 34 56 78`, `06.12.34.56.78`, `06-12-34-56-78`) acceptés ; `06 12 34` refusé ; nom fait d'espaces refusé, nom et téléphone stockés sans espaces superflus. Tests dans les tâches 1 et 3.
3. **Double clic sur « Réserver »** → une seule réservation (bouton désactivé pendant l'envoi). Vérification manuelle dans la tâche 4.
4. **Créneau pris entre-temps** (deux onglets réservent la dernière place) → le second reçoit « Ce créneau n'est plus disponible. » et revient au choix des créneaux. Test dans la tâche 3 (revérification dans la transaction), vérification manuelle dans la tâche 4.
5. **Navigateur qui a déjà l'ancienne Evolux** (ancien service worker) → après un rechargement, `/demo-resto/` et `/reserver` affichent la nouvelle version, jamais l'écran de connexion. Vérification dans la tâche 8.

---

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/data/schemas.ts` (modif.) | Types `Reservation`, `Service`, `StatutReservation`, `Origine`, `DemandeReservation`, `CreneauDispo` |
| `src/data/reservations.ts` (nouveau) | Règles pures : constantes, créneaux, couverts, disponibilités, validation |
| `src/data/reservations.test.ts` (nouveau) | Tests des règles |
| `src/data/db.ts` (modif.) | Base v2, magasin `reservations`, gardes `blocking`/`blocked`, amorçage des réservations |
| `src/data/seed.ts` (modif.) | `genererReservations(maintenant)` |
| `src/data/services.ts` (modif.) | `ReservationsService`, bus inter-onglets, annonce des nouvelles réservations |
| `src/data/reservations.service.test.ts` (nouveau) | Tests du service, de la migration et du bus |
| `src/features/reservations/champs.tsx` (nouveau) | Briques de formulaire partagées : personnes, bande de jours, grille de créneaux, coordonnées |
| `src/features/reserver/ReserverPage.tsx` (nouveau) | Module client public `/reserver` |
| `src/features/reservations/ReservationsPage.tsx` (nouveau) | Onglet équipe `/reservations` |
| `src/features/reservations/AjoutReservation.tsx` (nouveau) | Feuille « Ajouter » (téléphone) |
| `src/features/reservations/AlerteReservations.tsx` (nouveau) | Toast « Nouvelle réservation » dans l'app |
| `src/main.tsx`, `src/app/AppShell.tsx` (modif.) | Routes, entrée de navigation, montage de l'alerte |
| `src/pwa/Notifications.tsx` (modif.) | Ticket « base bloquée » |
| `public/widget.js` (nouveau) | Script d'intégration |
| `public/demo-resto/index.html` (nouveau) | Faux site « Le Comptoir » |
| `vite.config.ts` (modif.), `vercel.json` (nouveau) | PWA (exclusions, activation immédiate), réécriture SPA |
| `README.md` (modif.) | Section démo + check-list |

---

### Task 1: Types et règles de réservation

**Files:**
- Modify: `src/data/schemas.ts`
- Create: `src/data/reservations.ts`
- Test: `src/data/reservations.test.ts`

**Interfaces:**
- Produces (schemas.ts) :
  ```ts
  export type Service = 'midi' | 'soir';
  export type StatutReservation = 'confirmee' | 'annulee' | 'venue' | 'no-show';
  export type Origine = 'en-ligne' | 'telephone';
  export interface Reservation { id: Id; jour: Jour; heure: Heure; service: Service; personnes: number; nom: string; telephone: string; note?: string; statut: StatutReservation; origine: Origine; creeeLe: string; vueLe?: string }
  export interface DemandeReservation { jour: Jour; heure: Heure; personnes: number; nom: string; telephone: string; note?: string; origine: Origine }
  export interface CreneauDispo { heure: Heure; service: Service; disponible: boolean; couverts: number; capacite: number; depasse: boolean }
  ```
- Produces (reservations.ts) :
  - `REGLES` (constantes ci-dessus : `services.midi/soir {debut, fin, capacite}`, `pasMinutes: 30`, `personnesMaxEnLigne: 8`, `personnesMaxTelephone: 30`, `joursAVenir: 30`, `delaiMinutes: 60`)
  - `creneauxDuService(service: Service): Heure[]`
  - `serviceDe(heure: Heure): Service | null`
  - `couvertsReserves(reservations: Reservation[], jour: Jour, service: Service): number`
  - `creneauxDisponibles(jour: Jour, personnes: number, reservations: Reservation[], maintenant: Date, origine: Origine): CreneauDispo[]`
  - `normaliserTelephone(t: string): string` (retire espaces, points, tirets ; garde `+` initial)
  - `verifierDemande(d: DemandeReservation, reservations: Reservation[], maintenant: Date): string | null` — message d'erreur ou `null`
  - `ERREURS` : `{ nom: 'Le nom est obligatoire.', telephone: 'Le numéro de téléphone doit contenir au moins 10 chiffres.', personnesEnLigne: 'Pour plus de 8 personnes, appelez le restaurant.', personnes: 'Le nombre de personnes est invalide.', fenetre: 'Les réservations en ligne sont ouvertes jusqu\'à 30 jours à l\'avance.', passe: 'Ce créneau est déjà passé.', creneau: 'Ce créneau n\'existe pas.', complet: 'Ce créneau n\'est plus disponible.' }`

- [ ] **Step 1: Write the failing tests** (`maintenant = new Date(2026, 11, 4, 10, 0)` = ven. 4 déc. 10:00, `auj = '2026-12-04'`, helper `r(partiel)` qui fabrique une `Reservation` confirmée)

```ts
describe('creneauxDuService', () => {
  it('midi : 12:00 à 13:30 par 30 min', () => expect(creneauxDuService('midi')).toEqual(['12:00', '12:30', '13:00', '13:30']));
  it('soir : 19:00 à 21:30 par 30 min', () => expect(creneauxDuService('soir')).toEqual(['19:00', '19:30', '20:00', '20:30', '21:00', '21:30']));
});
it('serviceDe', () => { expect(serviceDe('12:30')).toBe('midi'); expect(serviceDe('21:30')).toBe('soir'); expect(serviceDe('16:00')).toBeNull(); });
it('couvertsReserves ignore les annulées, compte venue et no-show', () => {
  const rs = [r({ personnes: 4 }), r({ personnes: 2, statut: 'annulee' }), r({ personnes: 3, statut: 'no-show' }), r({ personnes: 5, statut: 'venue' }), r({ personnes: 6, service: 'soir', heure: '20:00' })];
  expect(couvertsReserves(rs, auj, 'midi')).toBe(12);
});
describe('creneauxDisponibles en ligne', () => {
  it('10 créneaux, tous libres un jour vide', () => expect(creneauxDisponibles(auj, 2, [], maintenant, 'en-ligne').filter((c) => c.disponible)).toHaveLength(10));
  it('créneau à moins de 60 min indisponible', () => {
    const c = creneauxDisponibles(auj, 2, [], new Date(2026, 11, 4, 11, 31), 'en-ligne');
    expect(c.find((x) => x.heure === '12:00')!.disponible).toBe(false);
    expect(c.find((x) => x.heure === '12:30')!.disponible).toBe(true);
  });
  it('à 22:00 plus rien aujourd’hui, tout demain', () => {
    const soir = new Date(2026, 11, 4, 22, 0);
    expect(creneauxDisponibles(auj, 2, [], soir, 'en-ligne').some((c) => c.disponible)).toBe(false);
    expect(creneauxDisponibles('2026-12-05', 2, [], soir, 'en-ligne').every((c) => c.disponible)).toBe(true);
  });
  it('groupe qui ne rentre plus : indisponible, couverts et capacité exposés', () => {
    const c = creneauxDisponibles(auj, 3, [r({ personnes: 38 })], maintenant, 'en-ligne').find((x) => x.heure === '13:00')!;
    expect(c).toMatchObject({ disponible: false, couverts: 38, capacite: 40 });
  });
  it('annulée libère la place', () => expect(creneauxDisponibles(auj, 3, [r({ personnes: 38, statut: 'annulee' })], maintenant, 'en-ligne').every((c) => c.disponible)).toBe(true));
  it('hors fenêtre (veille, J+31) ou > 8 personnes : liste vide', () => {
    expect(creneauxDisponibles('2026-12-03', 2, [], maintenant, 'en-ligne')).toEqual([]);
    expect(creneauxDisponibles('2027-01-04', 2, [], maintenant, 'en-ligne')).toEqual([]);
    expect(creneauxDisponibles('2027-01-03', 2, [], maintenant, 'en-ligne')).toHaveLength(10);
    expect(creneauxDisponibles(auj, 9, [], maintenant, 'en-ligne')).toEqual([]);
  });
});
describe('creneauxDisponibles téléphone', () => {
  it('créneau commencé et complet restent proposés, depasse signalé', () => {
    const c = creneauxDisponibles(auj, 4, [r({ personnes: 40 })], new Date(2026, 11, 4, 12, 40), 'telephone').find((x) => x.heure === '12:00')!;
    expect(c).toMatchObject({ disponible: true, depasse: true, couverts: 40 });
  });
  it('12 personnes acceptées, J+60 accepté, veille refusée', () => {
    expect(creneauxDisponibles(auj, 12, [], maintenant, 'telephone')).toHaveLength(10);
    expect(creneauxDisponibles('2027-02-02', 2, [], maintenant, 'telephone')).toHaveLength(10);
    expect(creneauxDisponibles('2026-12-03', 2, [], maintenant, 'telephone')).toEqual([]);
  });
});
describe('normaliserTelephone / verifierDemande', () => {
  const d = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({ jour: auj, heure: '20:00', personnes: 2, nom: 'Martin', telephone: '06 00 00 00 01', origine: 'en-ligne', ...p });
  it('normalise', () => { expect(normaliserTelephone('+33 6 12 34 56 78')).toBe('+33612345678'); expect(normaliserTelephone('06.12.34-56 78')).toBe('0612345678'); });
  it('accepte une demande valide', () => expect(verifierDemande(d(), [], maintenant)).toBeNull());
  it.each([
    [{ nom: '   ' }, ERREURS.nom],
    [{ telephone: '06 12 34' }, ERREURS.telephone],
    [{ personnes: 9 }, ERREURS.personnesEnLigne],
    [{ personnes: 0 }, ERREURS.personnes],
    [{ jour: '2027-01-04' }, ERREURS.fenetre],
    [{ heure: '16:00' }, ERREURS.creneau],
    [{ heure: '10:30' }, ERREURS.creneau],
    [{ jour: '2026-12-03' }, ERREURS.passe],
  ])('refuse %o', (p, msg) => expect(verifierDemande(d(p), [], maintenant)).toBe(msg));
  it('refuse un créneau complet en ligne', () => expect(verifierDemande(d({ personnes: 2 }), [r({ personnes: 59, service: 'soir', heure: '19:00' })], maintenant)).toBe(ERREURS.complet));
  it('téléphone : complet et 12 personnes acceptés, 31 refusé', () => {
    expect(verifierDemande(d({ origine: 'telephone', personnes: 12 }), [r({ personnes: 59, service: 'soir', heure: '19:00' })], maintenant)).toBeNull();
    expect(verifierDemande(d({ origine: 'telephone', personnes: 31 }), [], maintenant)).toBe(ERREURS.personnes);
  });
});
```

- [ ] **Step 2: Run `npx vitest run src/data/reservations.test.ts`** — Expected: FAIL (module introuvable).
- [ ] **Step 3: Add the types to `schemas.ts` and implement `src/data/reservations.ts`** with the signatures above. Use `dateDe`, `ajouterJours`, `jourDe` from `rules.ts`. Un créneau en ligne est `disponible` si `dateDe(jour, heure) >= maintenant + delaiMinutes` et `couverts + personnes <= capacite` ; `depasse = couverts + personnes > capacite`. `verifierDemande` contrôle dans l'ordre : nom, téléphone, personnes, créneau existant, jour passé/fenêtre, délai (`passe`), capacité (`complet`, en ligne seulement).
- [ ] **Step 4: Run `npx vitest run src/data/reservations.test.ts`** — Expected: PASS. Puis `npm run typecheck` — Expected: aucune erreur.
- [ ] **Step 5: Commit** — `git add src/data/schemas.ts src/data/reservations.ts src/data/reservations.test.ts && git commit -m "feat(reservations): types et règles de disponibilité"`

---

### Task 2: Base v2, migration et données de démo

**Files:**
- Modify: `src/data/db.ts`, `src/data/seed.ts`
- Test: `src/data/reservations.service.test.ts` (créé ici, complété en tâche 3)

**Interfaces:**
- Consumes: `Reservation`, `REGLES`, `creneauxDuService` (tâche 1).
- Produces:
  - magasin `reservations: { key: string; value: Reservation; indexes: { jour: string } }` ; `Magasin` l'inclut.
  - `genererReservations(maintenant: Date): Reservation[]` (seed.ts)
  - `surBaseBloquee(fn: () => void): () => void` (db.ts)

- [ ] **Step 1: Write the failing tests**

```ts
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
// beforeEach identique à services.test.ts (nom de base unique + reinitialiserConnexion)

describe('migration v1 → v2', () => {
  it('garde les données existantes et ajoute des réservations de démo', async () => {
    const nom = `migr-${Math.random()}`;
    const v1 = await openDB(nom, 1, { upgrade(db) {
      for (const m of ['produits', 'employes', 'points', 'meta']) db.createObjectStore(m, { keyPath: m === 'meta' ? 'cle' : 'id' });
      for (const m of ['creneaux', 'pointages', 'livraisons', 'releves']) db.createObjectStore(m, { keyPath: 'id' }).createIndex('jour', 'jour');
      db.createObjectStore('ventes', { keyPath: 'jour' });
    } });
    await v1.put('meta', { cle: 'amorce', valeur: 'x' });
    await v1.put('meta', { cle: 'ventes-v2', valeur: 'x' });
    await v1.put('produits', { id: 'p-test', nom: 'Test', zone: 'sec', unite: 'kg', quantite: 7, seuil: 1, prixAchat: 1 });
    v1.close();
    reinitialiserConnexion();
    const db = await ouvrirDB(nom);
    expect((await db.get('produits', 'p-test'))?.quantite).toBe(7);
    expect((await db.getAll('reservations')).length).toBeGreaterThan(0);
    expect(await db.get('meta', 'reservations-v1')).toBeDefined();
  });
});
describe('genererReservations', () => {
  it('reste sous 70 % de la capacité, déjà vues, créneaux valides', () => {
    const rs = genererReservations(new Date(2026, 11, 4, 10, 0));
    for (const service of ['midi', 'soir'] as const) for (let i = 0; i < 7; i++) {
      const jour = ajouterJours('2026-12-04', i);
      expect(couvertsReserves(rs, jour, service)).toBeLessThanOrEqual(REGLES.services[service].capacite * 0.7);
    }
    expect(rs.every((r) => r.vueLe && creneauxDuService(r.service).includes(r.heure))).toBe(true);
  });
});
```

- [ ] **Step 2: Run `npx vitest run src/data/reservations.service.test.ts`** — Expected: FAIL.
- [ ] **Step 3: Implement**
  - `genererReservations` : aujourd'hui → J+6, 3 à 6 réservations par service, déterministe (réutiliser `bruit`), noms inventés, téléphones `06 00 00 00 xx`, quelques notes (« Allergie fruits à coque », « Anniversaire »), origines mélangées, `vueLe` renseigné ; celles d'aujourd'hui déjà passées → `venue`. Les ajouter au retour de `genererDemo`.
  - `ouvrirDB` en version 2 : `upgrade(db, oldVersion)` crée les magasins v1 si `oldVersion < 1`, `reservations` (index `jour`) si `oldVersion < 2`. `blocking(_, __, event)` : fermer `event.target` puis `location.reload()` si `typeof location !== 'undefined'`. `blocked()` : prévenir les abonnés de `surBaseBloquee`.
  - `amorcer` : base neuve → mettre aussi les réservations et `meta reservations-v1` ; base déjà amorcée → `completerReservations(db)` (sur le modèle de `completerVentes`, n'écrit que si `reservations-v1` absent).
- [ ] **Step 4: Run `npm test`** — Expected: PASS (y compris les anciens tests).
- [ ] **Step 5: Commit** — `git commit -m "feat(reservations): base v2 et réservations de démo"`

---

### Task 3: Service de réservations et synchro entre onglets

**Files:**
- Modify: `src/data/services.ts`
- Test: `src/data/reservations.service.test.ts`

**Interfaces:**
- Consumes: tâches 1 et 2.
- Produces (dans `Services`, clé `reservations`) :
  ```ts
  export interface ReservationsService {
    duJour(jour: Jour): Promise<Reservation[]>;                 // triées par heure puis creeeLe
    couvertsParJour(debut: Jour, fin: Jour): Promise<Record<Jour, number>>; // non annulées, midi + soir
    disponibilites(jour: Jour, personnes: number, origine: Origine, maintenant?: Date): Promise<CreneauDispo[]>;
    reserver(d: DemandeReservation, maintenant?: Date): Promise<Reservation>; // rejette avec le message de verifierDemande
    changerStatut(id: Id, statut: StatutReservation): Promise<void>;
    marquerVues(ids: Id[], maintenant?: Date): Promise<void>;
  }
  ```
  - `surNouvelleReservation(fn: (r: Reservation) => void): () => void` — appelée quand **un autre onglet** crée une réservation `en-ligne`.
  - `surChangement` inchangé, mais déclenché aussi par les écritures des autres onglets.

- [ ] **Step 1: Write the failing tests**

```ts
const maintenant = new Date(2026, 11, 4, 10, 0);
const demande = (p = {}) => ({ jour: '2026-12-04', heure: '20:00', personnes: 2, nom: '  Martin ', telephone: '06 00 00 00 01', origine: 'en-ligne' as const, ...p });

it('reserver : enregistre confirmée, nom et téléphone normalisés, non vue', async () => {
  const r = await s.reservations.reserver(demande(), maintenant);
  expect(r).toMatchObject({ nom: 'Martin', telephone: '0600000001', statut: 'confirmee', service: 'soir', origine: 'en-ligne' });
  expect(r.vueLe).toBeUndefined();
  expect((await s.reservations.duJour('2026-12-04')).some((x) => x.id === r.id)).toBe(true);
});
it('reserver : refuse au-delà de la capacité, revérifié à l’écriture', async () => {
  const libres = 60 - (await couvertsDuSoir('2026-12-04'));         // helper à partir de duJour
  await s.reservations.reserver(demande({ personnes: libres - 1, origine: 'telephone' }), maintenant);
  await expect(s.reservations.reserver(demande({ personnes: 2 }), maintenant)).rejects.toThrow('Ce créneau n\'est plus disponible.');
});
it('reserver par téléphone : dépassement accepté', async () => {
  await s.reservations.reserver(demande({ personnes: 30, origine: 'telephone' }), maintenant);
  await expect(s.reservations.reserver(demande({ personnes: 30, origine: 'telephone' }), maintenant)).resolves.toBeDefined();
});
it('changerStatut annulee libère les couverts', async () => {
  const r = await s.reservations.reserver(demande({ personnes: 6 }), maintenant);
  const avant = (await s.reservations.couvertsParJour('2026-12-04', '2026-12-04'))['2026-12-04']!;
  await s.reservations.changerStatut(r.id, 'annulee');
  expect((await s.reservations.couvertsParJour('2026-12-04', '2026-12-04'))['2026-12-04']).toBe(avant - 6);
});
it('marquerVues', async () => {
  const r = await s.reservations.reserver(demande(), maintenant);
  await s.reservations.marquerVues([r.id], maintenant);
  expect((await s.reservations.duJour('2026-12-04')).find((x) => x.id === r.id)?.vueLe).toBe(maintenant.toISOString());
});
it('un message d’un autre onglet déclenche surChangement et surNouvelleReservation', async () => {
  const change = vi.fn(); const nouvelle = vi.fn();
  const off1 = surChangement(change); const off2 = surNouvelleReservation(nouvelle);
  const autreOnglet = new BroadcastChannel('evolux');
  const r = { id: 'r-x', origine: 'en-ligne' } as Reservation;
  autreOnglet.postMessage({ type: 'reservation', reservation: r });
  await vi.waitFor(() => { expect(change).toHaveBeenCalled(); expect(nouvelle).toHaveBeenCalledWith(r); });
  off1(); off2(); autreOnglet.close();
});
```

- [ ] **Step 2: Run `npx vitest run src/data/reservations.service.test.ts`** — Expected: FAIL.
- [ ] **Step 3: Implement** dans `services.ts` :
  - Canal `BroadcastChannel('evolux')` unique, créé au premier appel de `surChangement`, `surNouvelleReservation` ou `signaler` (il doit écouter avant toute écriture locale), ignoré si `typeof BroadcastChannel === 'undefined'` ; appeler `unref?.()` dessus pour ne pas retenir le processus Node pendant les tests. Messages : `{ type: 'change' }` et `{ type: 'reservation', reservation }`. À la réception de l'un ou l'autre → `bus.dispatchEvent(new Event('change'))` (sans re-diffuser) ; `reservation` → aussi les abonnés de `surNouvelleReservation`. `signaler()` diffuse `change` en plus du bus local.
  - `reserver` : dans **une** transaction `readwrite` sur `reservations`, relire les réservations du jour (index `jour`), `verifierDemande`, `throw new Error(message)` si refus, sinon `put` avec `id: 'r-' + crypto.randomUUID()`, `service: serviceDe(heure)`, `nom.trim()`, `normaliserTelephone`, `note?.trim() || undefined`, `statut: 'confirmee'`, `creeeLe: maintenant.toISOString()`. Après la transaction : `signaler()`, et si `origine === 'en-ligne'` diffuser `{ type: 'reservation' }`.
- [ ] **Step 4: Run `npm test`** — Expected: PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(reservations): service et synchro entre onglets"`

---

### Task 4: Module client `/reserver`

**Files:**
- Create: `src/features/reservations/champs.tsx`, `src/features/reserver/ReserverPage.tsx`
- Modify: `src/main.tsx` (route `reserver` **hors** de `<AppShell>`, à côté de `connexion`)

**Interfaces:**
- Consumes: `services.reservations.disponibilites / reserver`, `REGLES`, `ETABLISSEMENT`, `surBaseBloquee`.
- Produces (champs.tsx, réutilisés en tâche 6) :
  - `ChampPersonnes({ valeur, onChange, min, max }: { valeur: number; onChange: (n: number) => void; min: number; max: number })`
  - `BandeJours({ debut, nbJours, valeur, onChange, sousTitre }: { debut: Jour; nbJours: number; valeur: Jour; onChange: (j: Jour) => void; sousTitre?: (j: Jour) => ReactNode })`
  - `GrilleCreneaux({ creneaux, valeur, onChange, vide }: { creneaux: CreneauDispo[]; valeur: Heure | null; onChange: (h: Heure) => void; vide: string })` — groupée Midi / Soir, « Complet » pour un service sans créneau disponible, créneaux indisponibles `disabled`.
  - `ChampsCoordonnees({ valeurs, onChange }: { valeurs: { nom: string; telephone: string; note: string }; onChange: (v: …) => void })` — `autocomplete="name"`, `type="tel" autocomplete="tel"`, note `maxLength={200}`.

- [ ] **Step 1: Build `champs.tsx` and `ReserverPage`** suivant la maquette de la spec (section « Module de réservation »). Comportements imposés :
  - Personnes par défaut 2, bornes 1–8 ; à 8, sous le sélecteur : « Pour plus de 8 personnes, appelez-nous au 01 00 00 00 00. »
  - Jours : aujourd'hui → J+30. Changer de jour ou de nombre de personnes efface l'heure choisie si elle n'est plus disponible.
  - Aucun créneau aujourd'hui → texte « Plus de créneau aujourd'hui, choisissez un autre jour. »
  - Bouton : « Réserver pour {n} · {jour court} {heure} », désactivé tant qu'il manque l'heure, le nom ou le téléphone, **et pendant l'envoi**.
  - Erreur renvoyée par `reserver` affichée sous le bouton (`role="alert"`) ; si c'est `ERREURS.complet`, l'heure est effacée et les créneaux rechargés.
  - Confirmation : « Votre table est réservée » + récapitulatif (resto, jour long, heure, personnes, nom) + bouton « Fermer » qui fait `window.parent.postMessage({ type: 'evolux:fermer' }, '*')`. Le bouton ✕ d'en-tête et « Fermer » n'apparaissent que si `window.parent !== window`.
  - En-tête : `ETABLISSEMENT.nom` ; pied : « Réservation par Evolux ». Pas de sidebar, pas de session.
  - Base bloquée (`surBaseBloquee`) : message « Fermez les autres onglets de ce site puis rechargez la page. »
- [ ] **Step 2: Verify** — `npm run typecheck` sans erreur ; `npm run dev`, ouvrir http://localhost:5173/reserver **sans être connecté** : le module s'affiche (pas de redirection vers /connexion). Réserver 2 pers. ce soir → confirmation. Double-cliquer vite sur « Réserver » → une seule réservation (vérifier dans DevTools › Application › IndexedDB). Ouvrir deux onglets `/reserver`, prendre la dernière place dans l'un, puis tenter le même créneau dans l'autre → message « Ce créneau n'est plus disponible. » et retour aux créneaux. Largeur 375 px : rien ne déborde.
- [ ] **Step 3: Commit** — `git commit -m "feat(reservations): module client /reserver"`

---

### Task 5: Script d'intégration, faux site et mise en ligne

**Files:**
- Create: `public/widget.js`, `public/demo-resto/index.html`, `vercel.json`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: route `/reserver` (tâche 4), message `{ type: 'evolux:fermer' }`.
- Produces: `<script src="https://evolux-ai-test.vercel.app/widget.js" async></script>` (ligne à montrer sur le faux site).

- [ ] **Step 1: Write `public/widget.js`** — IIFE sans dépendance, ES2017 :
  - origine = `new URL(document.currentScript.src).origin` ; ne s'exécute qu'une fois (`window.__evoluxReservation`).
  - bouton flottant bas-droite « Réserver une table » (`aria-haspopup="dialog"`), prune `#830034`, texte blanc, styles injectés via une balise `<style>` aux classes préfixées `evx-`.
  - au clic : surcouche `role="dialog" aria-modal="true" aria-label="Réserver une table"`, iframe `${origine}/reserver` (`title="Réservation Le Comptoir"`) de 400 × 640 px max, plein écran sous 600 px de large ; scroll de la page bloqué ; focus sur l'iframe.
  - fermeture : clic sur le fond, `Échap`, ou `message` dont `event.origin === origine` et `event.source === iframe.contentWindow` et `data.type === 'evolux:fermer'` ; focus rendu au bouton ; l'iframe est retirée (le prochain clic repart d'un formulaire vierge).
- [ ] **Step 2: Write `public/demo-resto/index.html`** — page vitrine « Le Comptoir » (bistrot de quartier inventé, adresse fictive, horaires midi/soir conformes aux règles, carte courte, aplats chauds + serif ; aucune police ni couleur d'Evolux à part le bouton du script), `<script src="/widget.js" async></script>`, encart « Code d'intégration » montrant la ligne de l'interface ci-dessus dans un `<pre>`, lien « Ouvrir l'app Evolux » vers `/reservations` (`target="_blank"`).
- [ ] **Step 3: Config**
  - `vite.config.ts`, `workbox` : `navigateFallbackDenylist: [/^\/demo-resto\//, /^\/widget\.js$/]`, `skipWaiting: true`, `clientsClaim: true` (une nouvelle version prend la main dès qu'elle est installée : un rechargement suffit sur un navigateur qui avait l'ancienne Evolux ; le ticket « Nouvelle version prête » ne s'affichera plus, c'est voulu pour la démo).
  - `vercel.json` : `{ "rewrites": [{ "source": "/((?!demo-resto/|widget\\.js).*)", "destination": "/index.html" }] }` — aujourd'hui `/stock` répond 404 sur Vercel au premier chargement.
- [ ] **Step 4: Verify** — `npm run build && npm run preview` ; ouvrir http://localhost:4173/demo-resto/ : page du resto, bouton visible ; ouvrir → formulaire, `Échap` ferme, clic sur le fond ferme, réserver → « Fermer » ferme ; à 375 px la surcouche est plein écran. http://localhost:4173/widget.js renvoie du JavaScript (pas l'`index.html`).
- [ ] **Step 5: Commit** — `git commit -m "feat(reservations): script d'intégration, faux site et config Vercel/PWA"`

---

### Task 6: Onglet Réservations (équipe)

**Files:**
- Create: `src/features/reservations/ReservationsPage.tsx`, `src/features/reservations/AjoutReservation.tsx`
- Modify: `src/main.tsx` (route `reservations` dans `<AppShell>`), `src/app/AppShell.tsx` (`NAVIGATION`)

**Interfaces:**
- Consumes: `services.reservations.*`, briques de `champs.tsx`, `useData`, `useRetours`, `Feuille`, `EnTetePage`, `Progression`, `Badge`, `Vide`, `Squelette`.
- Produces: route `/reservations?jour=YYYY-MM-DD` (le paramètre choisit le jour affiché ; défaut aujourd'hui) — utilisée par la tâche 7.

- [ ] **Step 1: Navigation** — entrée `{ to: '/reservations', label: 'Réservations', court: 'Résas', icone: CalendarCheck }` après Planning.
- [ ] **Step 2: Build `ReservationsPage`** selon la spec (section « Onglet Réservations ») :
  - `EnTetePage` surtitre = jour long, titre « Réservations », action « Ajouter » (ouvre `AjoutReservation`).
  - `BandeJours` de la semaine du jour choisi (flèches semaine précédente/suivante), sous-titre = couverts du jour (`couvertsParJour`).
  - Sections Midi / Soir : `Progression` libellée « {couverts} / {capacité} couverts » (ton `orange` à partir de 90 %, `brique` au-delà de 100 %), puis lignes triées : heure, nom, `{n} pers.`, note, icône d'origine (globe = en ligne, téléphone), badge de statut (`confirmee` → « Confirmée » neutre, `venue` → « Venue » conforme, `no-show` → « Pas venue » alerte, `annulee` → « Annulée » neutre + ligne grisée et barrée). Badge « Nouvelle » (ton `marque`) si `origine === 'en-ligne' && !vueLe`.
  - Actions par ligne : « Venue », « Pas venue », « Annuler » (selon le statut courant ; une annulée propose « Rétablir » → `confirmee`). Après action : `notifier({ type: 'valide', titre: … })`.
  - 3 s après l'affichage d'un jour, `marquerVues` des réservations en ligne non vues de ce jour.
  - Vide : « Aucune réservation » / « Les réservations en ligne et par téléphone apparaîtront ici. »
- [ ] **Step 3: Build `AjoutReservation`** — `Feuille` titre « Nouvelle réservation », surtitre « Par téléphone » ; jour (date ≥ aujourd'hui), `ChampPersonnes` 1–30, `GrilleCreneaux` avec `disponibilites(..., 'telephone')`, `ChampsCoordonnees` ; si le créneau choisi a `depasse`, avertissement « Le service passera à {couverts + n} / {capacité} couverts. » ; enregistrer → `reserver({ …, origine: 'telephone' })`, fermer, `notifier({ type: 'valide', titre: 'Réservation ajoutée' })`.
- [ ] **Step 4: Verify** — `npm run typecheck` ; `npm run dev`, connecté : l'onglet apparaît (barre latérale et barre du bas). À 375 px, les 7 onglets de la barre du bas restent lisibles ; sinon retirer « Accueil » de la **barre du bas uniquement** et le noter dans le rapport. Les réservations de démo s'affichent ; Venue / Pas venue / Annuler / Rétablir mettent à jour badges et jauge ; ajouter 30 pers. ce midi affiche l'avertissement puis enregistre. Ouvrir `/reserver` dans un autre onglet, réserver : la ligne apparaît dans l'onglet Réservations **sans recharger**, avec « Nouvelle », qui disparaît après ~3 s.
- [ ] **Step 5: Commit** — `git commit -m "feat(reservations): onglet équipe et ajout par téléphone"`

---

### Task 7: Alerte « Nouvelle réservation » et base bloquée

**Files:**
- Create: `src/features/reservations/AlerteReservations.tsx`
- Modify: `src/app/AppShell.tsx` (monter `<AlerteReservations />` à côté de `<Notifications />`), `src/pwa/Notifications.tsx`

**Interfaces:**
- Consumes: `surNouvelleReservation`, `useRetours().notifier`, `surBaseBloquee`, route `/reservations?jour=`.

- [ ] **Step 1: Implement `AlerteReservations`** (rend `null`) : à chaque `surNouvelleReservation(r)`, `notifier({ type: 'nouveau', titre: 'Nouvelle réservation', texte: '{nom}, {n} pers. · {jour court} · {heure}', action: { label: 'Voir', onClick: () => navigate('/reservations?jour=' + r.jour) } })`.
- [ ] **Step 2: Base bloquée dans `Notifications`** — si `surBaseBloquee` se déclenche : `Ticket` `alerte`, titre « Mise à jour bloquée », texte « Ferme les autres onglets Evolux puis recharge cette page. »
- [ ] **Step 3: Verify** — app ouverte sur `/stock`, réserver depuis `/demo-resto/` dans un autre onglet : le ticket apparaît, « Voir » mène au bon jour. `npm run typecheck` et `npm test` passent.
- [ ] **Step 4: Commit** — `git commit -m "feat(reservations): alerte de nouvelle réservation"`

---

### Task 8: Check-list, vérification complète et mise en ligne de prévisualisation

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README** — ajouter « Réservations » au tableau `src/features/` et une section « Démo réservations » : adresses (`/demo-resto/`, `/reservations`), déroulé (ouvrir le faux site → réserver → ouvrir l'app dans un autre onglet du même navigateur → se connecter avec l'accès habituel), limite (les réservations restent dans ce navigateur), et « Si le formulaire affiche l'écran de connexion : recharger la page une fois (ancienne version en cache) ». **Aucun identifiant.**
- [ ] **Step 2: Full check** — `npm test` (tout PASS), `npm run build` (sans erreur), puis sur `npm run preview` le déroulé complet de la spec : faux site → réservation → apparition en direct + ticket dans l'app → Venue/Annuler → jauge à jour.
- [ ] **Step 3: Ancienne version en cache** — dans un profil de navigateur, ouvrir d'abord la version actuelle de https://evolux-ai-test.vercel.app (installe l'ancien service worker) ; le garder pour l'étape 6.
- [ ] **Step 4: graphify** — `python3 -c "from graphify.watch import _rebuild_code; from pathlib import Path; _rebuild_code(Path('.'))"` ; committer `graphify-out/` seulement s'il est déjà suivi par git.
- [ ] **Step 5: Commit puis push de la branche** — `git commit -m "docs(reservations): check-list de démo"` ; `git push -u origin feat/reservations`.
- [ ] **Step 6: Vérifier la prévisualisation Vercel** (`gh pr view`/`gh api` ou tableau Vercel pour l'adresse) : `/reserver`, `/reservations`, `/demo-resto/` répondent 200 au premier chargement ; `/widget.js` est du JavaScript ; déroulé complet ; dans le profil de l'étape 3, après **un** rechargement, `/demo-resto/` puis le formulaire affichent la nouvelle version. Si la prévisualisation est protégée par la connexion Vercel, le signaler à l'utilisateur.
- [ ] **Step 7: S'arrêter.** Fusion dans `main` (mise en ligne sur https://evolux-ai-test.vercel.app) **uniquement sur feu vert de l'utilisateur**.
