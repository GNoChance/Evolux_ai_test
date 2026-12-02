# Schéma global : Salle, Bar, Cuisine et Stocks

Document pour l'équipe (Erwann, Kevin, Noah) et le jury de la mission Evolux.AI. Il relie la prise de commande en salle aux écrans de production et au module Stocks. Détails : [parcours de commande](parcours-commande.md) et [stocks](stocks.md).

## 1. Vue d'ensemble

```mermaid
flowchart LR
    subgraph SALLE["Salle"]
        T["Tablette serveur<br/>plan, panier, envoi"]
    end

    T -->|"Envoyer"| R{"Routage<br/>selon le poste de l'article"}
    R -->|"poste bar"| B["Écran Bar"]
    R -->|"poste cuisine"| K["Écran Cuisine"]

    B --> S1["Statuts de ligne<br/>envoyée, en préparation, prête, servie"]
    K --> S1
    S1 -->|"prête : table signalée"| T
    T -->|"Annuler + motif"| S1

    R -->|"vente : recette x quantité"| J[("Journal des mouvements")]
    S1 -->|"annulation avant préparation"| J
    S1 -->|"annulation après préparation : perte"| J

    COMPT["Comptage, perte déclarée,<br/>ajustement"] --> J
    REC["Réception<br/>livraisons contrôlées"] -->|"livraison"| J

    J -->|"seule écriture de la quantité"| ST[("Stock<br/>produits")]

    ST --> AL["Alertes<br/>seuil, DLC, fraîcheur du comptage"]
    ST --> CM["Coût matière<br/>et marge par plat"]
    ST --> CS["Commande suggérée<br/>brouillon"]
    ST -->|"disponibilité en direct"| T

    CS -.->|"validation humaine, envoi hors application"| FOUR["Fournisseurs"]
    FOUR -->|"livraison"| REC
```

## 2. Exemple de service : du plat au décrément et à l'alerte

```mermaid
sequenceDiagram
    actor Serv as Serveur
    participant Tab as Tablette
    participant Cmd as Service commande
    participant Jrn as Journal et stock
    participant Cui as Écran Cuisine
    participant Al as Alertes

    Serv->>Tab: Table 4, un risotto
    Tab->>Cmd: ajouterLigne, statut brouillon
    Serv->>Tab: Envoyer
    Tab->>Cmd: envoyer
    Note over Cmd,Jrn: une seule transaction
    Cmd->>Jrn: mouvement vente par ingrédient<br/>riz, crème, beurre
    Jrn-->>Cmd: stock mis à jour, jamais sous 0
    Cmd-->>Cui: ticket de la table 4, ligne envoyée
    Cui->>Cmd: Je prépare
    Cui->>Cmd: Prêt
    Cmd-->>Tab: table signalée À servir
    Serv->>Cmd: Servi
    Jrn->>Al: recalcul : un ingrédient passe-t-il sous son seuil ?
    Note over Al: alerte affichée sur la page Stock<br/>et ligne ajoutée à la commande suggérée<br/>(pas de notification en V1)
```

## 3. Légende

| Élément | Signification |
|---|---|
| Rectangle | écran ou action de l'application |
| Losange | décision automatique (routage par poste) |
| Cylindre | donnée persistante locale (IndexedDB) |
| Trait plein | flux dans l'application |
| Trait pointillé | action humaine hors application : la commande suggérée n'est jamais envoyée |

**À retenir.**
- Un seul chemin modifie la quantité d'un produit : le **journal des mouvements**. Vente, annulation, livraison, ajustement, comptage et perte y passent tous.
- Les **alertes**, le **coût matière** et la **commande suggérée** sont calculés à la volée à partir du stock : aucune table dédiée.
- La **réception** referme la boucle : une livraison contrôlée ajoute au stock par un mouvement `livraison`.

**Limites de la V1.**
- **Un seul appareil** : les flux Tablette → Bar / Cuisine passent par la base locale du navigateur. Ils sont temps réel entre onglets d'un même navigateur, pas encore entre une tablette et un écran cuisine distincts (V2 : base partagée Supabase).
- **Alertes passives** : elles sont visibles à l'ouverture de la page Stock, sans notification (V2).
