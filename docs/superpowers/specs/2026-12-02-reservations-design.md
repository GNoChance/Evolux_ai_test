# Réservations en ligne — démo « extension à la Zenchef »

Date : 2026-12-02 · Branche : `feat/reservations` · Statut : à valider

## Intention

Le tech lead veut voir si Evolux peut proposer un module de réservation qu'un restaurant colle sur **son propre site** (comme Zenchef) : le client réserve sans quitter le site du resto, et l'équipe voit la réservation arriver dans Evolux.

Ce livrable est une **démo** pour convaincre le tech lead, pas un produit en production. Elle se présente sur **un seul ordinateur** : un onglet « site du restaurant », un onglet « app Evolux », côte à côte.

**Réussite :** devant le tech lead, on réserve depuis le faux site du resto et la réservation apparaît dans l'onglet Réservations de l'app, sans recharger, avec le total de couverts du service mis à jour. Le code d'intégration tient en une ligne et ressemble à ce qu'un vrai resto collerait.

## Objectifs

1. **Module de réservation** (côté client), affiché dans une fenêtre intégrée (iframe) servie par Evolux.
2. **Script d'intégration** : une balise `<script>` qu'on colle sur n'importe quelle page ; elle ajoute un bouton « Réserver une table » qui ouvre le module.
3. **Faux site du restaurant** « Le Comptoir » qui intègre ce script, pour la démo.
4. **Onglet Réservations** dans l'app (côté équipe) : réservations d'un jour, par service, avec actions.
5. **Mise à jour en direct** entre les onglets.

## Hors périmètre (non-objectifs)

- Serveur / Supabase (approche B, étape suivante si la démo convainc).
- SMS, e-mails, rappels, lien d'annulation pour le client.
- Plan de salle, attribution de tables, durée d'occupation des tables.
- Plusieurs restaurants, comptes, réglages éditables dans l'app (les règles sont des constantes).
- Acompte, empreinte bancaire, liste d'attente.
- Lien avec Chiffres (couverts réservés vs réalisés) et avec l'Accueil.

## Anti-objectifs (ce qui ferait rater la démo même si « ça marche »)

- Une réservation qui n'apparaît dans l'app qu'après un rechargement manuel.
- Un module qui ressemble à une page de l'app Evolux (sidebar, connexion…) au lieu d'un composant autonome posé sur le site d'un autre.
- Pouvoir réserver un créneau complet ou passé.
- Casser les données existantes des appareils déjà installés (migration de la base).

## Contraintes (tirées du projet)

- Données en **IndexedDB** via `idb` ([src/data/db.ts](../../../src/data/db.ts)), base en **version 1**. Les écrans ne parlent qu'à l'interface `Services` ([src/data/services.ts](../../../src/data/services.ts)) — les réservations suivent la même règle, pour que l'approche B ne soit qu'une autre implémentation.
- Le bus de changement actuel (`surChangement` / `signaler`) est un `EventTarget` **interne à l'onglet** : il ne prévient pas les autres onglets.
- `AppShell` redirige vers `/connexion` si on n'est pas connecté : le module public doit être **hors de `AppShell`**.
- PWA (vite-plugin-pwa / workbox) avec `navigateFallback: '/index.html'` : les pages statiques de démo ne doivent pas être avalées par ce repli.
- Barre du bas sur téléphone : déjà **6 onglets**.
- Données de démo : aucun nom de client réel ([src/data/seed.ts](../../../src/data/seed.ts)).
- DA « Prune » sobre, composants dans [src/design/](../../../src/design/), textes en français, tutoiement côté équipe.

## Approches envisagées

| | Approche | Pour | Contre |
|---|---|---|---|
| **A (retenue)** | Tout dans l'app, sans serveur. Module = route publique de l'app chargée en iframe depuis un faux site sur un autre port ; données en IndexedDB ; synchro entre onglets par `BroadcastChannel`. | Rapide, aucun compte à créer ; montre la vraie mécanique d'une extension (script + iframe servie par l'éditeur, comme Zenchef) ; passage à B localisé dans `Services`. | Démo sur un seul ordinateur. Sur un vrai domaine tiers, le stockage de l'iframe serait cloisonné : c'est précisément ce que B résoudra. |
| B | Mêmes écrans, réservations dans Supabase. | Réservation depuis un téléphone, vraie démo deux appareils. | ~2× le travail, bloqué tant que le compte Supabase n'existe pas, sécurisation du formulaire public. |
| C (écartée) | Notre propre petit serveur. | — | Plus d'infra que Supabase, alors que le projet a déjà choisi Supabase. |

**Choix : A**, validé par l'utilisateur le 2026-12-02.

## Conception

### Données

Nouveau type dans [src/data/schemas.ts](../../../src/data/schemas.ts) :

```ts
export type Service = 'midi' | 'soir';
export type StatutReservation = 'confirmee' | 'annulee' | 'venue' | 'no-show';
export type Origine = 'en-ligne' | 'telephone';

export interface Reservation {
  id: Id;
  jour: Jour;
  heure: Heure;            // créneau choisi, ex. '20:00'
  service: Service;        // déduit de l'heure, stocké pour filtrer simplement
  personnes: number;
  nom: string;
  telephone: string;
  note?: string;           // allergie, poussette, anniversaire…
  statut: StatutReservation;
  origine: Origine;
  creeeLe: string;         // ISO
  vueLe?: string;          // ISO — première fois que l'équipe l'a vue dans l'onglet
}
```

Base : passer `ouvrirDB` en **version 2**, avec un `upgrade(db, oldVersion)` qui ne crée les magasins v1 que si `oldVersion < 1` et ajoute `reservations` (clé `id`, index `jour`) si `oldVersion < 2`. Les appareils existants gardent leurs données. Ajouter les gardes `blocking` (fermer la connexion et recharger l'onglet, pour qu'un vieil onglet ne bloque pas la montée de version) et `blocked` (message clair « ferme les autres onglets Evolux ») — peu de code, évite un écran figé en démo.

### Conditions de la démo

- Lancée en local avec `npm run build && npm run preview` (localhost:4173), dans un **profil Chrome neuf ou une fenêtre de navigation privée** : aucun ancien service worker ni ancienne base. Pas de déploiement dans ce lot.
- Le plan inclut une courte **check-list d'avant-démo** dans le README (commande, profil neuf, ordre d'ouverture des onglets, connexion à l'app).

Données de démo : quelques réservations inventées sur aujourd'hui et les jours suivants (pour que l'onglet ne soit pas vide), ajoutées aussi aux bases déjà amorcées via un drapeau `meta` (`reservations-v1`), sur le modèle de `completerVentes`.

### Règles (constantes de démo, dans `rules.ts` ou un module dédié)

- Services : **midi 12:00 → 13:30**, **soir 19:00 → 21:30**, créneaux toutes les **30 min** (heures de *début* de repas proposées).
- Capacité : **40 couverts le midi, 60 le soir** (somme des `personnes` des réservations non annulées du service).
- Taille de groupe : **1 à 8** en ligne ; au-delà, le module affiche « Pour plus de 8 personnes, appelle-nous » avec un faux numéro.
- Fenêtre : **d'aujourd'hui à J+30**. Aujourd'hui, un créneau n'est proposé que s'il commence **au moins 1 h** après maintenant.
- Ouvert tous les jours (pas de jour de fermeture dans la démo).
- Un créneau est proposé si `couverts déjà réservés du service + personnes ≤ capacité`.

Fonction pure, testée : `creneauxDisponibles(jour, personnes, reservations, maintenant)` → liste de `{ heure, service, disponible }`.

**Réservations saisies par l'équipe (origine `telephone`) : règles assouplies.** C'est justement le canal des cas que le module refuse. Pas de limite à 8 (jusqu'à 30), pas de délai d'1 h ni de fenêtre J+30 (tout jour ≥ aujourd'hui, tout créneau du service même déjà commencé), et **le dépassement de capacité est permis** : la feuille affiche un avertissement (« Le service passera à 64 / 60 couverts ») mais enregistre. Côté code : `reserver` et les règles prennent l'origine en compte ; la feuille réutilise les champs du formulaire mais avec ses propres bornes. Les tests couvrent les deux origines.

### Service

Nouvelle entrée `reservations` dans `Services` :

```ts
export interface ReservationsService {
  duJour(jour: Jour): Promise<Reservation[]>;
  disponibilites(jour: Jour, personnes: number, maintenant?: Date): Promise<Array<{ heure: Heure; service: Service; disponible: boolean }>>;
  /** Revérifie la disponibilité au moment d'écrire (dans la même transaction) ; refuse sinon. */
  reserver(r: { jour: Jour; heure: Heure; personnes: number; nom: string; telephone: string; note?: string; origine: Origine }, maintenant?: Date): Promise<Reservation>;
  changerStatut(id: Id, statut: StatutReservation): Promise<void>;
  marquerVues(ids: Id[], maintenant?: Date): Promise<void>;
}
```

Validation dans `reserver` : nom non vide, téléphone plausible (au moins 10 chiffres une fois les espaces retirés), personnes dans les bornes, créneau valide et disponible. Messages d'erreur en français, affichables tels quels.

### Synchronisation entre onglets

`signaler()` poste aussi un message sur un `BroadcastChannel('evolux')` ; chaque onglet qui reçoit ce message déclenche son bus local. Résultat : **tous** les écrans existants deviennent aussi synchronisés entre onglets, sans modifier `useData`. Garder un repli silencieux si `BroadcastChannel` n'existe pas.

### Module de réservation (côté client) — route `/reserver`

- Route publique dans [src/main.tsx](../../../src/main.tsx), **hors de `AppShell`**, sans sidebar ni barre.
- Pensée pour vivre dans une iframe d'environ 400 × 640 px ; marche aussi ouverte seule.
- Étapes sur un seul écran qui se déroule : **nombre de personnes** → **date** (bande de jours défilante, aujourd'hui → J+30) → **créneaux** groupés Midi / Soir (les complets grisés et non cliquables, « Complet » si tout le service l'est) → **coordonnées** (nom, téléphone, note facultative) → **Réserver**.
- Écran de confirmation : récapitulatif (jour, heure, personnes, nom du resto) et bouton « Fermer » qui envoie `postMessage({ type: 'evolux:fermer' })` au parent.
- Si le créneau a été pris entre-temps, message clair et retour au choix des créneaux.
- Style : DA Prune sobre, mais en en-tête le **nom du restaurant** (`ETABLISSEMENT.nom`), pas « Evolux » ; mention discrète « Réservation par Evolux » en pied.
- Tutoiement ou vouvoiement : **vouvoiement** côté client (c'est le client du resto, pas l'équipe).

```
┌ Le Comptoir ─────────────── ✕ ┐
│ Réserver une table            │
│ Personnes  [–] 2 [+]          │
│ ‹ mer 2 · jeu 3 · VEN 4 · … › │
│ Midi   12:00 12:30 13:00 13:30│
│ Soir   19:00 19:30 [20:00] …  │
│ Nom ______  Téléphone ______  │
│ Note (facultatif) ________    │
│ [ Réserver pour 2 · ven 20:00]│
│        Réservation par Evolux │
└───────────────────────────────┘
```

### Script d'intégration — `public/widget.js`

Ce que le restaurant colle :

```html
<script src="https://<domaine-evolux>/widget.js" async></script>
```

Le script, sans dépendance et autonome :
- ajoute un bouton flottant « Réserver une table » (coin bas droit, couleur prune) ;
- au clic, ouvre une surcouche avec une iframe vers `/reserver` sur l'origine du script (déduite de `document.currentScript.src`) ;
- ferme la surcouche sur clic à l'extérieur, `Échap`, ou message `evolux:fermer` venant de cette origine (vérifier `event.origin`) ;
- sur petit écran, la surcouche prend tout l'écran.

### Faux site du restaurant — dossier `demo-resto/`, sur une **adresse distincte**

Décision de l'utilisateur (2026-12-02) : le faux site tourne sur une autre adresse que l'app, pour que le module soit réellement intégré « chez quelqu'un d'autre », comme Zenchef.

- Dossier `demo-resto/` à la racine du dépôt (hors de `public/`, donc pas servi par l'app ni précaché par la PWA).
- Servi sur **http://localhost:5500** par un petit serveur statique Node sans dépendance (`scripts/demo-resto.mjs`), lancé par `npm run demo:resto`. L'app reste sur **http://localhost:4173** (`npm run preview`).
- Page vitrine statique « Le Comptoir » (adresse, horaires, carte en quelques lignes, aplat ou illustration), dans un style **volontairement différent** de la DA Evolux, pour qu'on sente « le site d'un autre ». N'imite aucun vrai restaurant.
- Contient `<script src="http://localhost:4173/widget.js" async></script>` et, en bas, un encart « Code d'intégration » qui montre cette ligne (utile pendant la démo).
- Côté app : exclure `/widget.js` du repli de navigation de la PWA (`navigateFallbackDenylist`) ; vérifier que `/reserver` se charge bien dans une iframe depuis localhost:5500 (pas d'en-tête qui interdise l'intégration).
- **Première tâche du plan, avant tout le reste : vérifier le partage des données.** Les deux adresses ne diffèrent que par le port, donc c'est le même « site » pour le navigateur, et l'iframe devrait partager IndexedDB et `BroadcastChannel` avec l'onglet de l'app. Le prouver avec un essai jetable dans Chrome (écrire depuis l'iframe sur :5500, lire dans l'onglet :4173). Si ça ne marche pas, s'arrêter et revenir vers l'utilisateur avant de continuer.

### Onglet Réservations (côté équipe) — route `/reservations`

- Entrée dans `NAVIGATION` ([src/app/AppShell.tsx](../../../src/app/AppShell.tsx)) : label « Réservations », court « Résas », icône lucide `BookOpenCheck` ou `CalendarCheck`, placée après Planning.
- En-tête : `EnTetePage` avec la date, bouton **« Ajouter »** (réservation prise au téléphone, origine `telephone`) qui ouvre une `Feuille` avec le même formulaire et les mêmes règles.
- Navigation par jour (bande de jours comme dans Planning) avec, sous chaque jour, le nombre de couverts réservés.
- Deux sections **Midi** et **Soir**, chacune avec une jauge `Progression` « 38 / 60 couverts » puis la liste triée par heure : heure, nom, personnes, note, origine, badge de statut.
- Actions par ligne (menu ou boutons) : **Venu**, **Pas venu**, **Annuler** ; une réservation annulée reste visible, grisée, et ne compte plus dans les couverts.
- Les réservations en ligne non encore vues portent un badge **« Nouvelle »** ; elles sont marquées vues après quelques secondes d'affichage dans l'onglet.
- Quand une réservation en ligne arrive alors que l'app est ouverte (sur n'importe quel écran), un **toast** via le système existant ([src/pwa/Ticket.tsx](../../../src/pwa/Ticket.tsx), type `nouveau`) : « Nouvelle réservation · Martin, 4 pers. · ven. 4 déc. 20:00 », avec action « Voir ».
- États vides et chargement avec `Vide` / `Squelette`.

### Tests (Vitest, comme l'existant)

- `creneauxDisponibles` : capacité atteinte, groupe qui ne rentre plus, annulées non comptées, délai d'1 h aujourd'hui, bornes J+30, groupe > 8.
- `ReservationsService` sur `fake-indexeddb` : `reserver` valide/refusée, double réservation qui dépasse la capacité refusée, `changerStatut`, migration v1 → v2 qui conserve les données.

## Décisions prises par Claude (à vérifier)

- Réservations en ligne **confirmées d'office** (pas de validation manuelle par l'équipe) — c'est le comportement par défaut de Zenchef et ça rend la démo plus fluide.
- Capacité **par service** uniquement, pas par créneau ni par table.
- Règles en **constantes** (horaires, capacités, J+30, 1 h, 8 personnes), pas d'écran de réglages.
- **Ajout manuel** de réservations par l'équipe inclus (peu de travail en plus, très naturel dans la démo), avec des **règles assouplies** (groupes > 8, dernière minute, surbooking avec avertissement).
- Démo en **local (`npm run preview`) dans un profil neuf**, plus gardes de migration `blocking` / `blocked`.
- **Vouvoiement** dans le module client, tutoiement conservé dans l'app.
- 7ᵉ onglet dans la barre du bas sur téléphone, libellé court « Résas ».

## Laissé au constructeur

- Découpage exact des composants, nom du fichier de règles, icône précise.
- Contenu et style du faux site (tant qu'il ne ressemble pas à Evolux et n'imite aucun vrai restaurant).
- Durée avant de marquer une réservation « vue », animation d'arrivée.
- Vérifier visuellement la barre du bas à 375 px avec 7 onglets ; si c'est illisible, retirer « Accueil » de la barre du bas (le logo / la barre du haut y ramène) et le signaler.
- Lancer `graphify` en fin de modifications (règle du CLAUDE.md).
