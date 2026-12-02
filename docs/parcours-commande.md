# Prise de commande : parcours et liaison avec les stocks

Document pour l'équipe (Erwann, Kevin, Noah) et le jury de la mission Evolux.AI « Prise de commande et stocks ».

> Voir aussi : [le schéma global Salle, Bar, Cuisine et Stocks](schema-salle-bar-cuisine-stocks.md) et [le module Stocks](stocks.md) (journal des mouvements, alertes, coût matière, commande suggérée).

## 1. Objectif et périmètre

**Objectif.** Le serveur prend la commande en salle sur tablette. Elle part toute seule au bar ou en cuisine, sur des écrans séparés. Chaque envoi fait baisser le stock existant grâce à des recettes (quantité d'ingrédients par plat).

**Dans le périmètre**
- Plan de salle, ouverture d'une table, carte, panier, envoi (en une fois ou par vagues), suivi de la table.
- Écrans de production Bar et Cuisine.
- Décrément du stock à l'envoi, réintégration ou perte à l'annulation.
- Disponibilité des articles en direct (« Épuisé », « Plus que N »).

**Hors périmètre** (traités par d'autres modules ou plus tard) : Réservation, Concurrents, Matériel. L'encaissement et le split d'addition sont aussi hors V1 (voir section 7).

> **Limite connue de la V1 : un seul appareil.** Les données sont stockées dans le navigateur (IndexedDB). Les écrans Serveur, Bar et Cuisine se synchronisent en temps réel **entre les onglets d'un même navigateur**, mais pas encore entre deux appareils différents (tablette en salle et écran en cuisine). C'est la première étape de la V2 : une base partagée (Supabase), que l'interface `Services` permet de brancher sans modifier les écrans (voir section 7).

## 2. Parcours écran par écran

Tous les écrans sont dans l'application existante, avec les mêmes composants et la même identité visuelle. L'entrée « Service » est dans la navigation. Les écrans Bar et Cuisine s'ouvrent depuis les boutons en haut du plan de salle.

### 2.1 Plan de salle (serveur)
- **Route** : `/service`
- **Rôle** : voir d'un coup d'œil l'état de toutes les tables.
- **On voit** : une tuile par table (nom, couverts ou places), un badge d'état : *Libre*, *En préparation*, *À servir* (tuile verte quand au moins une ligne est prête), et le total des lignes envoyées.
- **Actions** : toucher une table ; ouvrir l'écran Bar ou Cuisine.

```
+----------------------------------------------+
| Service     [Écran bar] [Écran cuisine]      |
| 3 tables en cours sur 8 · 1 à servir         |
|                                              |
| +----------+ +----------+ +----------+       |
| | Table 1  | | Table 2  | | Table 3  |       |
| | (o) Libre| | En prépa.| | 2 à servir|      |
| |          | |  38,50 € | |  61,00 € |       |
| +----------+ +----------+ +----------+       |
+----------------------------------------------+
```

### 2.2 Choix des couverts
- **Route** : `/service/:tableId` (fenêtre qui s'ouvre sur une table libre)
- **Rôle** : démarrer une commande.
- **On voit** : un compteur de couverts (2 par défaut).
- **Actions** : ajuster avec + / −, puis « Ouvrir la table ». Fermer la fenêtre ramène au plan.

```
+------------------------------+
| Table 4 : combien de couverts?|
|        [ - ]   2   [ + ]     |
| [        Ouvrir la table   ] |
+------------------------------+
```

### 2.3 Carte
- **Route** : `/service/:tableId`, onglet **Carte**
- **Rôle** : ajouter des articles en peu de gestes (toucher l'article, puis « Ajouter » : 2 touches).
- **On voit** : les catégories (Entrées, Plats, Desserts, Boissons) et de gros boutons avec nom et prix. Un article dont un ingrédient manque est grisé avec le badge **Épuisé**. S'il reste 3 portions ou moins : **Plus que N**.
- **Actions** : changer de catégorie, toucher un article, aller au panier.

```
+----------------------------------------------+
| [Carte] [Panier 2] [Suivi]                   |
| [Entrées][Plats][Desserts][Boissons]         |
| +-------------+ +-------------+              |
| | Risotto     | | Pavé saumon |              |
| | crémeux     | | beurre blanc|              |
| | 17,00 €     | | 22,00 €     |              |
| |             | | Plus que 2  |              |
| +-------------+ +-------------+              |
| +-------------+                              |
| | Tartare     |  (grisé)                     |
| | Épuisé      |                              |
| +-------------+                              |
+----------------------------------------------+
```

### 2.4 Fiche article
- **Route** : fenêtre sur `/service/:tableId`
- **Rôle** : préciser la ligne avant de l'ajouter.
- **On voit** : quantité, option si l'article en a (ex. cuisson : Bleu, Saignant, À point, Bien cuit), une note libre, et un champ **Allergie** séparé de la note, repéré en rouge. Les allergènes connus de l'article sont rappelés.
- **Actions** : « Ajouter » (désactivé tant qu'une option obligatoire n'est pas choisie). La quantité est limitée au nombre de portions possibles.

```
+--------------------------------------+
| Filet de bœuf, frites      27,00 €   |
|        [ - ]   2   [ + ]             |
| Cuisson: [Bleu][Saignant][À point]   |
| Note: sauce à part                   |
| Allergie: gluten                     |
| [      Ajouter · 54,00 €           ] |
+--------------------------------------+
```

### 2.5 Panier et envoi par vagues
- **Route** : `/service/:tableId`, onglet **Panier**
- **Rôle** : relire, corriger puis envoyer.
- **On voit** : les lignes en brouillon, groupées par vague dans l'ordre du repas (Entrées, Plats, Desserts, Boissons). Chaque ligne a sa quantité, sa note, son badge rouge d'allergie et un sélecteur de vague. Une suggestion discrète peut apparaître (ex. « Aucune boisson pour l'instant »), avec un lien vers la carte. Elle ne bloque jamais l'envoi.
- **Actions** : modifier la quantité ou la vague, retirer une ligne (sans impact sur le stock), **Envoyer boissons + entrées** (le bouton principal envoie les boissons et la première vague de plats ; entrées, sinon plats), puis lancer chaque vague suivante avec son bouton (« Lancer les plats », « Lancer les desserts »). Un lien discret « Tout envoyer maintenant » envoie tout d'un coup.

```
+----------------------------------------------+
| Entrées            [Envoyer les entrées]     |
|  Mozzarella di bufala    [-] 1 [+]  Vague v  |
| Plats              [Lancer les plats]        |
|  Filet de bœuf · À point [-] 2 [+]  Vague v  |
|  (!) Allergie : gluten                       |
| (i) Aucune boisson : proposer de quoi boire? |
| [   Envoyer boissons + entrées (3)         ] |
+----------------------------------------------+
```

### 2.6 Suivi de la table
- **Route** : `/service/:tableId`, onglet **Suivi**
- **Rôle** : savoir où en est chaque ligne et réagir.
- **On voit** : chaque ligne envoyée avec son statut (Envoyée, En préparation, Prête, Servie, Annulée), son poste, l'heure d'envoi et l'attente en minutes. Les lignes annulées sont barrées, avec le motif et la mention « perte » ou « stock réintégré ».
- **Actions** : **Tout servir (N)** en haut du suivi dès que 2 lignes ou plus sont prêtes (les plats arrivent en général ensemble : un seul geste les passe toutes en *Servie*, bar et cuisine compris) ; **Servi** sur une ligne prête ; **Annuler** sur une ligne envoyée, en préparation ou prête (motif obligatoire) ; **Libérer la table** quand plus rien n'est en cours.

```
+----------------------------------------------+
| 1 × Mozzarella di bufala     [Servie]        |
| 2 × Filet de bœuf · À point  [Prête]         |
|   (!) Allergie : gluten                      |
|   [  Servi  ] [ Annuler ]                    |
| 1 × Eau pétillante  ~~annulée~~  [Annulée]   |
|   Motif : Erreur de saisie · stock réintégré |
| Total des lignes envoyées            61,00 € |
+----------------------------------------------+
```

### 2.7 Écran Bar et écran Cuisine
- **Routes** : `/bar` et `/cuisine` (une seule page, paramétrée par le poste)
- **Rôle** : préparer ce qui a été envoyé, rien d'autre. Le bar ne voit que les boissons, la cuisine que les plats, entrées et desserts.
- **On voit** : une file de tickets, un par table, les plus anciens en premier. Chaque ticket affiche le chronomètre depuis l'envoi (il passe en rouge après 10 minutes pour les lignes encore à préparer), les lignes avec option et note, le badge rouge d'allergie, et les lignes annulées barrées avec leur motif (visibles 10 minutes).
- **Actions** : **Je prépare** (la ligne passe en préparation), puis **Prêt**. Le serveur voit alors la table passer à « À servir ».
- **Temps réel** : l'écran se met à jour dès qu'une écriture a lieu, y compris depuis un autre onglet du même navigateur.

```
+----------------------------------------------+
| Cuisine                                      |
| 3 lignes à préparer · 2 tables               |
| +------------------------+ +---------------+ |
| | Table 2        (T) 12 min| | Table 5  4 min| |
| | 2 × Filet · À point    | | 1 × Risotto   | |
| | (!) Allergie : gluten  | | [ Je prépare ]| |
| | [ Prêt ]               | +---------------+ |
| | 1 × Tartare ~~annulée~~|                   |
| +------------------------+                   |
+----------------------------------------------+
```

## 3. Cas du service réel

| Situation | Ce qui se passe |
|---|---|
| **Erreur avant l'envoi** | La ligne est en brouillon : on la retire ou on la modifie. Aucun impact sur le stock. |
| **Annulation après envoi, avant préparation** (statut *Envoyée*) | Motif obligatoire. Les ingrédients retirés à l'envoi sont **remis en stock** à l'identique. La ligne est barrée, sans perte. |
| **Annulation après le début de la préparation** (*En préparation* ou *Prête*) | Motif obligatoire. Le produit est déjà lancé : **pas de réintégration**, la ligne est marquée **perte**. Le motif et la perte restent dans l'historique de la table. |
| **Ligne déjà servie** | Elle ne peut plus être annulée dans l'application (cas à traiter à l'addition, V2). |
| **Allergie** | Champ dédié sur la fiche article, jamais noyé dans la note. Badge rouge plein dans le panier, le suivi et chez le bar ou la cuisine. |
| **Produit épuisé** | Si un ingrédient ne suffit pas pour une portion, l'article est grisé sur la carte (badge « Épuisé »). Avec 3 portions ou moins, le badge « Plus que N » prévient le serveur. Le calcul est refait à chaque changement de stock. |
| **Envoi par vagues** | Chaque ligne a une vague (boissons, entrées, plats, desserts), proposée selon la catégorie et modifiable. Le premier envoi part avec les boissons et les entrées (ou les plats s'il n'y a pas d'entrées) ; le serveur lance la suite vague par vague (ou tout d'un coup) quand la table est prête. Seules les lignes de la vague partent, et seules elles consomment du stock. |
| **Double tap sur « Envoyer »** | Idempotent : seules les lignes encore en brouillon partent. Un second appel, même simultané, n'envoie rien et ne décrémente pas deux fois (vérifié par un test). |
| **Stock insuffisant au moment de l'envoi** | Le stock ne descend jamais sous 0 : on retire ce qui reste. La quantité réellement retirée est mémorisée sur la ligne, pour que la réintégration soit juste. |
| **Hors-ligne** | **V1** : tout est stocké sur l'appareil (IndexedDB), l'application fonctionne sans réseau. Les écrans se synchronisent entre onglets du même navigateur. Un seul appareil tient donc lieu de « serveur » local. **V2** : base partagée en temps réel entre tablettes et écrans, avec file d'envoi pour rejouer les actions faites hors-ligne (voir section 7). |

## 4. Schémas

### 4.1 Statuts d'une ligne

```mermaid
stateDiagram-v2
    [*] --> brouillon: ajout au panier
    brouillon --> [*]: suppression (aucun impact stock)
    brouillon --> envoyee: Envoyer (stock décrémenté)
    envoyee --> en_preparation: Je prépare
    envoyee --> prete: Prêt (boisson rapide)
    en_preparation --> prete: Prêt
    prete --> servie: Servi
    envoyee --> annulee: Annuler + motif (stock réintégré)
    en_preparation --> annulee: Annuler + motif (perte)
    prete --> annulee: Annuler + motif (perte)
    servie --> [*]
    annulee --> [*]
```

(`en_preparation` correspond au statut `en-preparation` dans le code.)

### 4.2 Flux salle, bar / cuisine, stocks

```mermaid
flowchart LR
    S[Serveur<br/>tablette] -->|Envoyer| C{Commande<br/>lignes en brouillon}
    C -->|une transaction| E[Lignes passent<br/>en envoyée]
    C -->|recette x quantité| ST[(Stock<br/>produits)]
    E -->|poste = bar| B[Écran Bar]
    E -->|poste = cuisine| K[Écran Cuisine]
    B -->|Je prépare puis Prêt| P[Ligne prête]
    K -->|Je prépare puis Prêt| P
    P -->|Servi| SV[Servie]
    P -.->|table signalée À servir| S
    S -->|Annuler avant préparation| R[Réintégration au stock]
    S -->|Annuler après préparation| L[Perte, pas de réintégration]
    R --> ST
    ST -->|disponibilité en direct| CARTE["Carte : Épuisé ou Plus que N"]
    CARTE --> S
```

## 5. Liaison avec les stocks

- **Décrément à l'envoi.** Au passage brouillon vers envoyée, pour chaque ligne : quantité commandée × quantité de chaque ingrédient de la recette. Lignes et produits sont modifiés dans **la même transaction** IndexedDB : soit tout est enregistré, soit rien.
- **Recettes.** Chaque article de la carte liste ses ingrédients (`produitId` + quantité dans l'unité du produit de stock). Exemple : un risotto consomme 0,08 kg de riz arborio, 0,05 L de crème et 0,02 kg de beurre. Les produits sont ceux de la page Stock existante : aucune seconde base de stock.
- **Plancher à zéro.** Comme l'ajustement manuel, le stock ne devient jamais négatif.
- **Réintégration.** Annulation d'une ligne *Envoyée* : on remet exactement les quantités mémorisées sur la ligne à l'envoi.
- **Perte.** Annulation d'une ligne *En préparation* ou *Prête* : rien n'est remis en stock, la ligne porte `perte: true` avec son motif. Elles alimentent le suivi des pertes par motif (voir [stocks.md](stocks.md)).
- **Disponibilité en direct.** Une fonction pure calcule le nombre de portions possibles : pour chaque ingrédient, stock divisé par quantité de la recette, on garde le plus petit résultat arrondi vers le bas. 0 donne « Épuisé » ; de 1 à 3 donne « Plus que N ». Les réceptions de marchandises (module Réception) et les ajustements de stock relèvent donc aussi la disponibilité sur la carte.
- **Limite connue de la V1.** La disponibilité est calculée pour une portion à partir du stock courant : le contenu du panier non envoyé n'est pas déduit. Le plafond de quantité de la fiche article utilise le même calcul.

## 6. Modèle de données

Nouveaux magasins IndexedDB (base passée en **version 2** pour la commande, puis en **version 3** pour le journal des mouvements, voir [stocks.md](stocks.md) ; les magasins existants ne sont jamais recréés). Amorçage de la carte et des tables, y compris pour les bases déjà existantes, via la clé `commande-v1` de la table `meta`.

| Magasin | Contenu principal |
|---|---|
| `articles` | `Article` : `id`, `nom`, `categorie`, `prix` (€ TTC), `poste` (`bar` ou `cuisine`, hérité de la catégorie et surchargeable), `recette` (liste de `{ produitId, quantite }`), `options?` (libellé + choix), `allergenes?` |
| `tables` | `TableSalle` : `id`, `nom`, `places` (8 tables de démonstration) |
| `commandes` | `Commande` : `id`, `tableId`, `couverts`, `ouverteA`, `clotureeA?`, `lignes`, `historique` |

`LigneCommande` (dans la commande) :
- identité : `id`, `articleId`, `nom`, `prix` (figé à la vente), `quantite`, `poste`, `vague`
- statut : `brouillon`, `envoyee`, `en-preparation`, `prete`, `servie`, `annulee`
- détails : `note?`, `allergie?`, `options?`
- horodatages : `creeeA`, `envoyeeA?`, `priseEnChargeA?`, `preteA?`, `servieA?`, `annuleeA?`
- annulation : `motifAnnulation?`, `perte?`
- stock : `consommation?` (ce qui a réellement été retiré à l'envoi)

`EvenementCommande` : `{ a (horodatage), par (Salle, Bar, Cuisine), action }`. L'historique est minimal : ouverture, envois, prises en charge, plats prêts, services, annulations (avec motif et sort du stock), libération de la table.

Le statut d'une commande n'est pas stocké : il est **dérivé des lignes** (vide, brouillon, en cours, prête, servie, annulée), une ligne prête passant avant le reste pour que le plan de salle signale « À servir ».

Code : types dans `src/data/schemas.ts`, règles pures (disponibilité, suggestion, statut dérivé) dans `src/data/rules.ts`, services dans `src/data/services.ts` (`carte`, `commande`), écrans dans `src/features/service/`.

## 7. Ce qui reste pour la V2

- **Backend temps réel** (Supabase) : une base partagée entre toutes les tablettes et écrans, au lieu d'IndexedDB local. L'interface `Services` est déjà faite pour accueillir une autre implémentation sans toucher aux écrans.
- **Hors-ligne complet** avec file d'envoi : rejouer les commandes saisies sans réseau, avec résolution des conflits (deux tablettes sur la même table).
- **Synchro entre appareils** : la V1 synchronise les onglets d'un même navigateur (BroadcastChannel), pas des appareils différents.
- **Addition** : split d'addition, encaissement, moyens de paiement, TVA.
- **Identité du serveur** : « qui a fait quoi » dans l'historique (aujourd'hui seulement le poste : Salle, Bar, Cuisine).
- **Disponibilité plus fine** : tenir compte du panier en cours et des commandes déjà envoyées de la même table.
- **Carte** : écran de gestion (prix, recettes, options, disponibilité manuelle), allergènes imposés par article, modificateurs (sans, supplément).
- **Impression ou sonnerie** : ticket papier, alerte sonore à l'arrivée d'une commande et quand un plat est prêt.
- **Tests de bout en bout** sur tablette réelle.
