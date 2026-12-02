# Réservations, lot 1 : le service au quotidien

Reprendre, en local (IndexedDB, sans serveur), le cœur du module Réservation du logiciel Evolux-AI du lead tech (admin.evolux-ai.com, onglet Boss → Réservation), écran « Aujourd'hui ». Inventaire de référence : analyse du code client de ce logiciel (statuts, transitions, messages).

## Objectifs
- **Statuts du service** : Confirmée → Arrivée → Installée → Terminée ; Absente ; Annulée (avec motif). Transitions autorisées :
  confirmée → arrivée | installée | absente | annulée ; arrivée → installée | annulée ; installée → terminée ; absente → confirmée (« Rouvrir ») ; terminée et annulée sont finales.
  Chaque passage est daté (`arriveeLe`, `installeeLe`, `termineeLe`, `annuleeLe`) et noté dans un **historique** de la réservation (« État : Confirmée → Arrivée », « Tables : — → Table 3 », création).
  Le bouton « Annuler » de la notification (5 s) remet le statut précédent, même depuis un statut final : c'est une correction, pas une transition.
- **Plusieurs tables par réservation** (`tableIds`) ; une réservation est placée quand la somme des places couvre le nombre de personnes. Installer une réservation sans table demande d'abord la table.
- **Passage** : client sans réservation installé tout de suite, service en cours seulement, nombre de personnes, nom facultatif, une table libre obligatoire.
- **Origine** : téléphone, sur place (formulaire « Ajouter »), en ligne (module), passage.
- **Doublon** : à l'ajout, même numéro (≥ 6 chiffres) déjà réservé ce jour-là sur ce service → « Ce client a déjà une réservation à HH:MM », enregistrer quand même possible.
- **Vue « Aujourd'hui »** (remplace la vue Réservations) : un service à la fois (Midi / Soir), chiffres du service (couverts, réservations, à placer — filtre), réservations groupées par créneau (heure + couverts), recherche (≥ 2 caractères : nom sans accents ou chiffres du téléphone), « Terminées et annulées (n) » repliées, une action rapide par ligne (Client arrivé / Installer / Terminer / Placer), Absente proposée 15 min après l'heure.
- **Nouveautés** : pastille sur l'onglet Réservations (réservations en ligne pas encore vues) et bip (deux notes) à l'arrivée d'une réservation en ligne si le son est activé (réglage mémorisé sur l'appareil).

## Données existantes (navigateurs déjà utilisés)
Conversion une seule fois (meta `statuts-v2`) : `venue` → `terminee` (datée de l'heure de fin prévue), `no-show` → `absente`, `tableId` → `tableIds: [tableId]`. Lecture tolérante en attendant (une réservation non convertie reste lisible).

## Non-objectifs (lots suivants)
Réglages (horaires par jour, durées, fermetures, zones), plan dessiné et éditeur, liste d'attente, prévisions, réservation en ligne avec validation et acompte, fidélité, campagnes, synchronisation entre appareils (serveur).

## Décisions prises sans le serveur du lead tech
- Pas de rôles ni d'auteur dans l'historique (pas de comptes dans cette version).
- Heure de référence = horloge de l'appareil.
- « Visite » d'un client = réservation arrivée, installée ou terminée.
