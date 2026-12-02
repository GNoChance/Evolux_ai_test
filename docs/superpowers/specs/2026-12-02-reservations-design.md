# Réservations en ligne — démo « extension à la Zenchef »

Date : 2026-12-02 · Branche : `feat/reservations` · Statut : à valider

## Intention

Le tech lead veut voir si Evolux peut proposer un module de réservation qu'un restaurant colle sur **son propre site** (comme Zenchef) : le client réserve sans quitter le site du resto, et l'équipe voit la réservation arriver dans Evolux.

Ce livrable est une **démo** pour convaincre le tech lead, pas un produit en production. Le tech lead l'ouvre **lui-même, sur la version en ligne (Vercel)**, dans **un seul navigateur** : un onglet « site du restaurant », un onglet « app Evolux ».

**Réussite :** le tech lead réserve depuis le faux site du resto et la réservation apparaît dans l'onglet Réservations de l'app, sans recharger, avec le total de couverts du service mis à jour. Le code d'intégration tient en une ligne et ressemble à ce qu'un vrai resto collerait.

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
- PWA (vite-plugin-pwa / workbox) avec `navigateFallback: '/index.html'` et `registerType: 'prompt'` : les pages statiques de démo ne doivent pas être avalées par ce repli, et un navigateur qui a déjà l'ancienne version garde l'ancien `index.html` en cache tant que la mise à jour n'est pas acceptée.
- Hébergement : **Vercel** (https://evolux-ai-test.vercel.app), relié au dépôt GitHub `GNoChance/Evolux_ai_test`. Aucun `vercel.json` dans le dépôt : vérifier que les adresses profondes (`/reserver`, `/reservations`) répondent bien au premier chargement, sinon ajouter la réécriture SPA (en excluant `/demo-resto/` et les fichiers statiques).
- Pas de serveur : chaque navigateur a ses propres données. Les réservations faites dans le navigateur du tech lead n'existent que dans ce navigateur.
- Barre du bas sur téléphone : déjà **6 onglets**.
- Données de démo : aucun nom de client réel ([src/data/seed.ts](../../../src/data/seed.ts)).
- DA « Prune » sobre, composants dans [src/design/](../../../src/design/), textes en français, tutoiement côté équipe.

## Approches envisagées

| | Approche | Pour | Contre |
|---|---|---|---|
| A (abandonnée) | Sans serveur, faux site sur une autre adresse (autre port en local). | Adresse distincte crédible. | Ne marche qu'en local : en ligne, deux sites différents → stockage de l'iframe cloisonné, les réservations n'arriveraient jamais dans l'app. Incompatible avec « le tech lead teste sur Vercel ». |
| **A′ (retenue)** | Sans serveur, faux site **sur la même adresse que l'app** (`/demo-resto/`). Module = route publique de l'app chargée en iframe ; données en IndexedDB ; synchro entre onglets par `BroadcastChannel`. | Marche sur Vercel dans le navigateur du tech lead, aucun compte à créer, le plus rapide ; montre la mécanique d'une extension (script + iframe servie par l'éditeur) ; passage à B localisé dans `Services`. | Le faux site et l'app ont visiblement la même adresse ; pas de réservation depuis un autre appareil. |
| B (refusée) | Réservations dans Supabase, faux site sur son propre projet Vercel. | Adresse distincte, réservation depuis un téléphone. | Compte Supabase à créer, ~2× le travail, sécurisation des données clients. L'utilisateur a choisi « sans Supabase ». |
| C (écartée) | Notre propre serveur ou une base hébergée chez Vercel. | — | Autant de configuration que Supabase, direction non choisie par le projet. |

**Choix : A′**, décidé par l'utilisateur le 2026-12-02 (démo sur Vercel, sans Supabase).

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

- Le tech lead ouvre lui-même **https://evolux-ai-test.vercel.app/demo-resto/** dans son navigateur, réserve, puis ouvre l'app (`/reservations`, connexion avec l'accès existant) dans un autre onglet du **même navigateur**.
- **Ancienne version en cache :** un navigateur qui a déjà visité Evolux a l'ancien service worker, qui servirait l'ancien `index.html` à l'iframe (→ `/reserver` tomberait sur la connexion). Le constructeur choisit la parade (par ex. activer la nouvelle version sans attendre pour cette livraison) et la **teste dans un navigateur qui avait l'ancienne version**.
- **Mise en ligne :** pousser la branche `feat/reservations` (Vercel crée normalement une adresse de prévisualisation) ; vérifier d'abord sur cette adresse. Si elle est protégée par la connexion Vercel, ou pour la démo finale, fusionner dans `main` **uniquement avec le feu vert de l'utilisateur**.
- Tester d'abord en local avec `npm run build && npm run preview` (localhost:4173).
- Le plan inclut une courte **check-list d'avant-démo** dans le README (adresse à ouvrir, ordre des onglets, connexion à l'app, quoi faire si l'ancienne version s'affiche).
- Ne jamais écrire les identifiants de connexion dans le dépôt, le README ou les tests.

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

### Faux site du restaurant — `public/demo-resto/index.html`, **même adresse que l'app**

Décision de l'utilisateur (2026-12-02) : démo sur Vercel, sans Supabase → le faux site est servi par l'app elle-même, à `https://evolux-ai-test.vercel.app/demo-resto/`. C'est ce qui permet à l'iframe du module de partager les données (IndexedDB, `BroadcastChannel`) avec l'onglet de l'app.

- Page vitrine statique « Le Comptoir » (adresse, horaires, carte en quelques lignes, aplat ou illustration), dans un style **volontairement différent** de la DA Evolux, pour qu'on sente « le site d'un autre » malgré l'adresse commune. N'imite aucun vrai restaurant.
- Contient `<script src="/widget.js" async></script>` et, en bas, un encart « Code d'intégration » qui montre la ligne qu'un resto collerait, avec l'adresse complète (`https://evolux-ai-test.vercel.app/widget.js`), plus un lien « Ouvrir l'app Evolux » vers `/reservations` dans un nouvel onglet.
- Le script garde malgré tout la logique d'une vraie extension (origine déduite de `currentScript.src`, vérification de `event.origin`), pour que le passage à un vrai site tiers (approche B) ne change rien côté resto.
- Exclure `/demo-resto/` et `/widget.js` du repli de navigation de la PWA (`navigateFallbackDenylist`) et vérifier en `npm run preview` puis en ligne.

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
- Gardes de migration `blocking` / `blocked`, et parade contre l'ancienne version en cache.
- Démo d'abord sur l'**adresse de prévisualisation Vercel** de la branche ; fusion dans `main` seulement sur feu vert.
- **Vouvoiement** dans le module client, tutoiement conservé dans l'app.
- 7ᵉ onglet dans la barre du bas sur téléphone, libellé court « Résas ».

## Laissé au constructeur

- Découpage exact des composants, nom du fichier de règles, icône précise.
- Contenu et style du faux site (tant qu'il ne ressemble pas à Evolux et n'imite aucun vrai restaurant).
- Durée avant de marquer une réservation « vue », animation d'arrivée.
- Vérifier visuellement la barre du bas à 375 px avec 7 onglets ; si c'est illisible, retirer « Accueil » de la barre du bas (le logo / la barre du haut y ramène) et le signaler.
- Lancer `graphify` en fin de modifications (règle du CLAUDE.md).
