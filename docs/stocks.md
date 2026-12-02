# Stocks : journal des mouvements, comptage, alertes, coût matière et commande suggérée

Document pour l'équipe (Erwann, Kevin, Noah) et le jury de la mission Evolux.AI « Prise de commande et stocks ». Il complète [le parcours de prise de commande](parcours-commande.md) et s'appuie sur [le schéma global](schema-salle-bar-cuisine-stocks.md).

## 1. Objectif

Un stock fiable, c'est un stock dont on sait **pourquoi** il a bougé. Avant ce module, la quantité d'un produit était simplement écrasée à chaque opération : impossible de savoir si un manque venait d'une vente, d'une casse ou d'une erreur de saisie.

Le module apporte, dans cet ordre :
1. un **journal des mouvements** (la fondation) ;
2. le **comptage** et les **pertes déclarées** ;
3. des **alertes** (seuil, DLC, fraîcheur du comptage) ;
4. le **coût matière et la marge** de chaque plat ;
5. une **commande fournisseur suggérée**, en brouillon.

## 2. Principe du journal : stock théorique contre stock réel

- Le **stock théorique** est celui que l'application calcule : stock initial, plus les livraisons, moins les ventes, etc.
- Le **stock réel** est ce qu'il y a vraiment sur l'étagère.
- La différence entre les deux (casse non déclarée, portions généreuses, vol, erreur de recette) n'est visible que si chaque mouvement est tracé et si l'on **compte régulièrement**. Le comptage ramène le théorique au réel et inscrit l'écart au journal.

Chaque mouvement enregistre : le produit, le type, la quantité signée (dans l'unité du produit), la quantité **avant** et **après**, la date, un motif, la référence de l'origine (ligne de commande ou livraison) et le **coût unitaire** (prix d'achat au moment du mouvement, pour valoriser les écarts même si le prix change ensuite).

**Règle d'architecture.** Une seule fonction, `appliquerMouvement` (`src/data/journal.ts`), modifie `Produit.quantite`. Elle écrit le mouvement dans **la même transaction** IndexedDB. Elle empêche aussi le stock de descendre sous 0 : le mouvement enregistre ce qui a vraiment bougé. Aucun autre code n'écrit la quantité d'un produit.

## 3. Déclencheurs et types de mouvement

| Déclencheur | Type | Quantité | Référence | Remarque |
|---|---|---|---|---|
| Première ouverture après la mise à jour (migration) | `initial` | stock du jour | n/a | un par produit, clé `stock-v1` |
| Envoi d'une ligne de commande | `vente` | négative, recette × quantité | ligne | un mouvement par ingrédient ; plafonné au stock disponible |
| Annulation d'une ligne envoyée, pas encore prise en charge | `annulation` | positive, ce qui avait été retiré | ligne | réintégration à l'identique |
| Annulation d'une ligne en préparation ou prête | `perte` | **0** | ligne | voir ci-dessous |
| Validation d'une livraison (lignes conformes reçues) | `livraison` | positive | livraison | motif : nom du fournisseur |
| Ajustement manuel de la quantité | `ajustement` | différence avec l'ancien stock | n/a | motif « Ajustement manuel » |
| Comptage physique | `ajustement` | écart compté − théorique | n/a | motif « Comptage », met à jour `compteLe` |
| Perte déclarée | `perte` | négative | n/a | motif : casse, DLC, repas du personnel, offert, autre |

**Annulation après préparation : le choix retenu.** Le stock a déjà été retiré à l'envoi (mouvement `vente`). On ne le retire donc pas une seconde fois. On écrit un mouvement `perte` de **quantité 0** (avant = après) qui porte la quantité perdue dans le champ `perdu` et la catégorie `annulation`. Avantages : le stock reste juste, la perte est bien visible dans le journal, rattachée à la ligne, et elle entre dans la synthèse des pertes avec sa valeur.

## 4. Comptage et écart

`stock.compter(produitId, quantiteComptee)` :
1. lit le stock théorique ;
2. écrit un mouvement `ajustement` (motif « Comptage ») qui recale le stock sur le compte ;
3. enregistre la date du dernier comptage sur le produit (`compteLe`) ;
4. renvoie l'écart : théorique, compté, écart en quantité et **écart en euros HT** (écart × prix d'achat).

Dans l'écran, le stock théorique n'est dévoilé qu'**après** la saisie, pour que la personne compte sans être influencée. Un comptage sans écart écrit tout de même un mouvement (quantité 0) : il prouve que le comptage a eu lieu.

## 5. Pertes déclarées et synthèse par motif

`stock.declarerPerte(produitId, quantite, motif)` avec les motifs : **casse**, **DLC dépassée**, **repas du personnel**, **offert**, **autre**. Le mouvement `perte` est négatif.

La **synthèse des pertes** (écran Pertes, 7 derniers jours) regroupe par motif :
- la valeur perdue en euros HT : somme de (quantité perdue × coût unitaire du moment) ;
- le nombre de mouvements ;
- les quantités **par unité** (on n'additionne jamais des kilos et des pièces).

Elle inclut une catégorie supplémentaire, **annulation après préparation**, alimentée par les mouvements de quantité 0 décrits plus haut.

Les **écarts de comptage négatifs** (mouvements `ajustement` de motif « Comptage », quantité < 0) forment une ligne distincte, **« Écart d'inventaire (non expliqué) »**, en quantité et en €. Elle reste hors du total des pertes déclarées : une perte déclarée a une cause connue, un écart d'inventaire non. Les écarts positifs (surplus) sont ignorés.

## 6. Alertes

Toutes sont **calculées à la volée** à partir des produits (fonctions pures de `src/data/rules.ts`, testées). Aucune table d'alertes.

**Limite de la V1 : les alertes sont passives.** Elles s'affichent dans le bandeau de la page Stock (et l'accueil signale les produits sous le seuil), mais aucune notification n'est envoyée au moment où un produit passe sous son seuil ou approche de sa DLC. Les notifications actives sont prévues en V2.

| Alerte | Règle |
|---|---|
| Sous le seuil | quantité inférieure au seuil du produit ; rupture à 0. Triées de la plus critique à la moins critique. |
| À écouler en priorité | DLC dans 2 jours ou moins, ou dépassée, produit encore en stock. Liste triée par DLC croissante. Constante `JOURS_DLC_ALERTE`. |
| Fraîcheur du comptage | pour chaque produit : « Compté aujourd'hui », « Compté il y a N j » ou « Jamais compté ». Signalé au-delà de 7 jours (`JOURS_COMPTAGE_ANCIEN`). |

La fraîcheur est affichée sur chaque carte produit et résumée dans le bandeau d'alertes : une alerte de seuil n'a de sens que si le stock affiché est récent.

## 7. Coût matière et marge par plat

Formules (`coutMatiere`, `margePlat`) :

- coût matière = Σ (quantité de l'ingrédient dans la recette × prix d'achat HT du produit) ;
- prix HT = prix TTC ÷ (1 + TVA de l'article) : champ `tva` de l'article, 10 % par défaut (`TVA_RESTAURATION`), 20 % pour les boissons alcoolisées (`TVA_ALCOOL`, vin du seed) ;
- marge = prix HT − coût matière ;
- ratio = coût matière ÷ prix HT.

**Seuil d'alerte : 30 %** (`SEUIL_COUT_MATIERE`). Au-dessus, le plat reçoit un badge « Au-dessus de 30 % ». Un plat sans recette, ou dont un ingrédient est introuvable, est marqué « Recette incomplète » (son coût est sous-estimé).

Exemple avec les données de démonstration : le filet de bœuf (27 € TTC) consomme 0,2 kg de filet, 0,2 kg de frites et 0,02 kg de beurre aux prix d'achat de la démo. Son ratio dépasse 30 % : il apparaît en tête de liste avec le badge.

Migration `tva-v1` (`meta`) : les articles d'une base existante reçoivent le taux du seed par id, 10 % si l'id est inconnu. Les nouveaux articles alcoolisés doivent porter `tva: 0.2`.

## 8. Suggestion de commande fournisseur

Pour chaque produit sous le seuil (`suggererCommande`) :

- quantité suggérée = 2 × seuil − quantité en stock ;
- **arrondi** au-dessus : pièces entières ; kg et L par demi-unité ;
- groupée par **fournisseur** ; montant estimé = quantité × prix d'achat.

`Produit.fournisseur` est renseigné dans les données de démonstration. Pour une base existante, la migration le déduit de la **dernière livraison** contenant le produit ; à défaut : « Fournisseur à définir » (groupe affiché en dernier).

C'est un **brouillon** : l'écran permet de modifier les quantités et recalcule les totaux, mais **rien n'est envoyé** à un fournisseur et rien n'est enregistré. La mention « Brouillon à valider, rien n'est envoyé » est affichée en haut de l'écran.

## 9. Écrans et routes

La navigation du bas ne change pas : le module vit sous **Stock**, avec des sous-onglets.

| Route | Écran | Contenu |
|---|---|---|
| `/stock` | Produits | bandeau d'alertes (sous le seuil, à écouler, à recompter) ; par produit : ajuster, **Compter**, **Perte**, **Historique** (15 derniers mouvements) |
| `/stock/couts` | Coût matière | plats triés par ratio décroissant, coût, marge, badge au-dessus de 30 % |
| `/stock/commande` | Commande suggérée | brouillon par fournisseur, quantités modifiables, total estimé |
| `/stock/pertes` | Pertes | synthèse par motif sur 7 jours |

## 10. Modèle de données

Base IndexedDB **version 3** (mise à niveau incrémentale : les stores existants ne sont pas recréés).

```text
mouvements (clé id, index produitId, index date)
  MouvementStock {
    id, produitId,
    type: 'initial' | 'vente' | 'annulation' | 'perte' | 'livraison' | 'ajustement',
    quantite (signée, unité du produit), avant, apres,
    date (ISO), motif?, refId? (ligne ou livraison),
    coutUnitaire (prix d'achat au moment du mouvement),
    categoriePerte? ('casse' | 'dlc' | 'repas-personnel' | 'offert' | 'autre' | 'annulation'),
    perdu? (quantité perdue, positive, utile quand le stock n'a pas bougé)
  }

produits
  Produit { ..., fournisseur?, compteLe? }   // deux champs ajoutés
```

Migration : clé `meta` `stock-v1`. Elle crée un mouvement `initial` par produit (id `mv-initial-<produit>`) et renseigne le fournisseur. Elle n'écrase aucune donnée.

## 11. Points à trancher

- TVA : confirmer avec le comptable les taux par article (alcool 20 %, reste 10 %).
- Rendement des matières (épluchures, pertes de cuisson) : non pris en compte, la recette donne directement la quantité de produit consommée.
- Seuils de comptage (7 jours) et de coût matière (30 %) : valeurs de départ, à confirmer avec le restaurateur.

## 12. V2

- **Inventaire tournant guidé** : chaque soir, l'application propose 3 produits à compter (priorité aux plus chers, aux plus anciens comptages et aux gros écarts passés).
- **Recalibrage des recettes** par les écarts : si un produit manque toujours en proportion d'un plat, ajuster la quantité de la recette.
- **Plat du jour anti-gaspi** : suggérer un plat qui utilise les produits à DLC proche.
- **Envoi des commandes fournisseurs** (e-mail ou EDI) après validation humaine.
- **Prix moyen pondéré** et **lots / FIFO** : valoriser le stock et suivre les DLC par lot plutôt que par produit.
- **Synchronisation Supabase** : identifiants UUID, journal en lecture seule côté serveur, plusieurs appareils.
