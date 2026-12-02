# Outillage Claude pour Evolux : agents adaptés, `/deployer`, `/verif-demo`

Date : 2026-12-02 · Statut : à valider

## Intention

Le dossier `.claude/` du dépôt contient un skill (`/brainstorm`) et six agents écrits pour un autre projet (« Soirées de Dédé » : Supabase, jeux, chibis). On les adapte à Evolux, et on ajoute deux skills pour les deux tâches qui font perdre du temps : **mettre en ligne sur Vercel** et **vérifier avant une démo**. Le tech lead s'en sert aussi : tout est **versionné** et doit marcher sur n'importe quel poste (pas de chemin ni de profil propres à un poste).

**Réussite :** sur un poste qui a cloné le dépôt, `/deployer` met `main` en ligne après confirmation et dit « en ligne et vérifié » ou ce qui ne va pas ; `/verif-demo` rend un verdict prêt / pas prêt identique chez tout le monde, et `npm run verif:demo` marche même sans Claude.

## Objectifs

1. Réécrire pour Evolux : `/brainstorm`, `lead-tech-idees`, `avocat-du-diable`, `sonnet-dev`, `opus-expert`, `haiku-rapide`, `fable-createur`.
2. `version.json` publié à chaque build (commit + date) pour savoir quelle version est réellement en ligne.
3. Script `npm run verif:demo -- <adresse>` : contrôles d'adresses + parcours de démo complet dans un Chromium headless (Playwright).
4. Script `npm run attendre:deploiement -- <commit> [adresse]` : attend que le site serve ce commit.
5. Skills `/deployer` et `/verif-demo` qui enchaînent ces scripts, demandent confirmation avant d'envoyer `main`, et traduisent les résultats.

## Hors périmètre

- Vérification automatique sur GitHub (CI) — possible plus tard grâce aux scripts, pas dans ce lot.
- Déploiement par la CLI Vercel ; on garde l'intégration Git existante (push sur `main` = production).
- Tests de l'adresse de prévisualisation Vercel (protégée par la connexion Vercel).
- Modifier les skills globaux de l'utilisateur (`/reprise`, `/fin-session`…).

## Anti-objectifs

- Un skill qui envoie sur `main` sans confirmation explicite.
- Un script qui utilise ou demande les identifiants de connexion de l'app.
- Un verdict « prêt » alors que le site sert encore l'ancienne version.
- Des consignes d'agents qui parlent encore de Supabase, de jeux ou de chibis.

## Contraintes

- Windows : Vitest et Vite doivent tourner depuis un chemin à lettre de lecteur **majuscule** (`C:\…`) ; les skills le rappellent (PowerShell `Set-Location 'C:\…'`).
- Production Vercel : `https://evolux-ai-test.vercel.app` (adresse par défaut des scripts, surchargeable).
- Les commits du même SHA déclenchent un déploiement de prévisualisation **et** un de production : le statut GitHub ne suffit pas à savoir que la production est à jour → on lit `version.json`.
- La session de l'app est locale : la clé `localStorage` `evolux.session` suffit ; le script la pose directement, sans identifiants.
- Les réservations faites par le script vivent dans le navigateur jetable du script : aucune trace chez les vrais utilisateurs.
- Service worker : `version.json` ne doit être ni précaché ni mis en cache (lu avec `cache: 'no-store'`).

## Approches

| | Approche | Pour | Contre |
|---|---|---|---|
| A | Skills en instructions seulement (gh, curl, navigateur piloté par Claude) | Rien à installer | Dépend des outils du poste ; résultat variable |
| **B (retenue)** | Scripts versionnés (Playwright pour le parcours, `version.json` pour la version en ligne) que les skills lancent et interprètent | Même verdict partout, utilisable sans Claude et en CI plus tard | Nouvelle dépendance de dev (Playwright, ~150 Mo de Chromium au premier lancement) |
| C | Script sans dépendance pour les adresses + parcours fait par Claude | Pas de Playwright | Garde la fragilité de A pour la partie importante |

Choix de l'utilisateur : **B** (2026-12-02).

## Conception

### `version.json`

Petit plugin Vite dans `vite.config.ts` qui, au build, émet `dist/version.json` :

```json
{ "commit": "<sha complet>", "construitLe": "<ISO>" }
```

Commit : `VERCEL_GIT_COMMIT_SHA` si présent (build Vercel), sinon `git rev-parse HEAD`, sinon `"inconnu"`. Pas précaché (les globs du SW n'incluent pas `json`), servi tel quel par Vercel (fichier existant, la réécriture SPA ne s'applique pas).

### `scripts/attendre-deploiement.mjs`

`npm run attendre:deploiement -- <commit> [adresse]`. Interroge `<adresse>/version.json` (sans cache) toutes les 10 s, jusqu'à 6 min. Succès dès que `commit` correspond (préfixe accepté) ; échec en fin d'attente avec le dernier commit vu. Code de sortie 0/1, sortie courte en français.

### `scripts/verif-demo.mjs`

`npm run verif:demo -- [adresse]` (défaut : production ; `http://localhost:4173` pour un build local). Étapes, chacune affichée ✓ / ✗ :

1. **Version** : lit `version.json`, affiche commit court et date (avertit si absent).
2. **Adresses** : 200 pour `/`, `/stock`, `/reserver`, `/reservations`, `/demo-resto/` ; `/widget.js` en JavaScript ; `/demo-resto` mène à `/demo-resto/` (redirection serveur ou route de l'app).
3. **Parcours** (Chromium headless, contexte neuf) :
   - session posée par `addInitScript` (`evolux.session`) ;
   - page A : `/reservations` ; page B : `/demo-resto/` ;
   - B : clic « Réserver une table », dans l'iframe choisir le **dernier créneau disponible** du premier jour qui en a, nom « Vérif démo », téléphone factice, réserver → « Votre table est réservée », « Fermer » ferme la surcouche ;
   - A : le ticket « Nouvelle réservation · Vérif démo… » apparaît et la ligne « Vérif démo » est dans la liste du jour (naviguer via « Voir »).
4. **Verdict** : « PRÊT pour la démo » ou « PAS PRÊT » + étapes en échec ; code de sortie 0/1 ; capture d'écran de la page en échec dans `verif-demo-out/` (ignoré par git).

Playwright : dépendance de dev `playwright` ; au premier lancement, si Chromium manque, le script affiche la commande `npx playwright install chromium` et s'arrête (pas d'installation silencieuse).

### Skill `/deployer`

1. Vérifier : branche `main`, arbre propre (hors fichiers non suivis), à jour avec `origin/main` (`git fetch`), au moins un commit à envoyer.
2. `npm test` et `npm run build` depuis `C:\…` sous Windows ; tout échec → arrêt.
3. Montrer les commits à envoyer, **demander confirmation** (AskUserQuestion) ; refus → arrêt.
4. `git push origin main`, puis `npm run attendre:deploiement -- <sha>`.
5. Enchaîner `/verif-demo` sur la production ; résumé : en ligne (commit, durée), verdict, pièges à rappeler.

### Skill `/verif-demo`

Lance `npm run verif:demo -- <adresse>` (argument du skill, sinon production), lit la sortie, rend un verdict en 5 lignes max ; en cas d'échec, regarde la capture et propose la cause probable. Rappelle les pièges connus (ancienne version en cache → retaper `/demo-resto/` ; « Mise à jour bloquée » → fermer les vieux onglets ; prévisualisation Vercel protégée).

### Agents et `/brainstorm` adaptés

Noms conservés (habitudes de l'utilisateur), contenus réécrits pour Evolux :

| Fichier | Rôle Evolux |
|---|---|
| `lead-tech-idees` | Propose des fonctionnalités pour restaurateurs et équipes (cuisine, salle, gérance), format inchangé ; boussole : faire gagner du temps en plein service. Contexte : `ls src/features/`, interface `Services`. |
| `avocat-du-diable` | Grille : faisabilité (local-first IndexedDB, `Services`, PWA hors ligne, pas de serveur), simplicité en plein service (une main, gants, 10 s), valeur métier (temps, argent, HACCP), originalité vs l'existant, coût/risque (migrations de base, données de démo). |
| `/brainstorm` | Même orchestration ; description recentrée « débat d'idées produit Evolux » pour la distinguer du brainstorming de conception. Idée retenue → superpowers:brainstorming → plan. |
| `sonnet-dev` | Dev principal : React 19, Vite, Tailwind v4 (tokens DA dans `src/index.css`), idb (base versionnée, `upgrade` incrémental), `Services`, Vitest + fake-indexeddb, PWA, Vercel ; textes FR (tutoiement équipe, vouvoiement client) ; vérif `npm test` + `npm run build` depuis `C:\`. |
| `opus-expert` | Bugs difficiles (migrations IndexedDB, service worker/cache, synchro entre onglets, transactions) et architecture (ex. passage à Supabase). |
| `haiku-rapide` | Petites tâches cadrées : textes, styles, données de démo, git simple ; s'arrête si ça touche la base, le SW ou la logique métier. |
| `fable-createur` | Rédaction : textes d'interface et messages d'erreur, données de démo réalistes et inventées, contenus des pages de démo, notes de version ; jamais de vrai nom de client ni de restaurant réel. |

Les consignes « économie de tokens » sont gardées, avec la liste des fichiers à ne pas lire adaptée (`package-lock.json`, `dist/`, `dev-dist/`, `public/icons/`, `verif-demo-out/`).

## Décisions prises par Claude (à vérifier)

- Noms des agents et de `/brainstorm` conservés.
- Production par défaut : `https://evolux-ai-test.vercel.app` ; attente max 6 min.
- Le script choisit le dernier créneau disponible du premier jour libre (le plus tardif, donc rarement trop proche de l'heure).
- `/deployer` enchaîne toujours `/verif-demo`.
- Pas de CI dans ce lot.

## Laissé au constructeur

Mise en forme exacte des sorties, sélecteurs Playwright (préférer rôles et textes visibles), structure interne des scripts, emplacement du plugin `version.json`.
