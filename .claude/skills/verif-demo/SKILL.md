---
name: verif-demo
description: À utiliser quand quelqu'un va montrer Evolux (démo, tech lead, client, réunion) et demande si c'est prêt, « vérifie la démo », « tout marche ? », ou juste après une mise en ligne ; aussi pour contrôler un build local avant de le montrer.
argument-hint: "[adresse, défaut : production — ex. http://localhost:4173]"
---

# /verif-demo — la démo est-elle prête ?

Un seul contrôle fait foi : `npm run verif:demo`. Il vérifie la version en ligne, les adresses clés, puis joue le parcours complet (faux site → module de réservation → réservation → notification et liste dans l'app) dans un Chromium headless **jetable**.

## Étapes

1. **Lancer le contrôle** depuis la racine du dépôt (sous Windows, chemin `C:\…` en majuscule, PowerShell) :
   ```
   npm run verif:demo -- <adresse>
   ```
   Sans argument : production `https://evolux-ai-test.vercel.app`. Build local : `npm run build && npm run preview` d'abord, puis `-- http://localhost:4173`.
2. **Code de sortie 2** (prérequis manquant) : faire ce que le script affiche (`npm install`, ou une fois `npx playwright install chromium`) puis relancer.
3. **Version attendue** : sur la production, le script compare lui-même le commit servi à `origin/main` (après `git fetch`) ; pour un build local ou un autre commit, passer `-- <adresse> --attendu <commit>`. « Le site sert X, attendu Y » → la production n'est pas à jour (`/deployer`, ou attendre un déploiement en cours avec `npm run attendre:deploiement -- <commit>`).
4. **En cas d'échec** : ouvrir les captures `verif-demo-out/<étape>-*.png` indiquées et en déduire la cause probable.

## Compte rendu (cette forme, 6 lignes max)

1. **Verdict** : `PRÊT` (code 0 et commit attendu), `PAS PRÊT` (code 1 : étape en échec + cause probable + correctif), ou `INCERTAIN` (prérequis manquant, version inconnue : dire ce qui n'a pas été vérifié).
2. Commit en ligne (7 caractères) et s'il correspond à `origin/main`.
3. Une ligne par bloc : version, adresses, parcours (✓ / ✗), en citant la ligne du script en cas d'échec.
4. **À dire au présentateur** (toujours) :
   - le parcours se fait dans **un seul navigateur** : faux site `/demo-resto/` et app `/reservations` dans deux onglets, connecté à l'app ;
   - si la première visite affiche Evolux au lieu du Comptoir (ancienne version en cache) : attendre 5 s et **retaper** `/demo-resto/` ;
   - « Mise à jour bloquée » : fermer les vieux onglets Evolux puis recharger.

## Ce que le contrôle n'est pas

| Idée reçue | Réalité |
|---|---|
| « La réservation “Vérif démo” va apparaître pendant la démo » | Non : les réservations vivent dans le navigateur qui les crée ; celle du script disparaît avec son Chromium jetable. |
| « Il faut aussi tester à la main avec curl / un navigateur piloté » | Le script fait déjà ces contrôles, de la même façon chez tout le monde. N'ajouter rien sans raison précise. |
| « Tester l'adresse de prévisualisation Vercel » | Elle est protégée par la connexion Vercel : le script ne peut pas y entrer. Tester la production ou un build local. |
| « PRÊT veut dire que la session du présentateur marche » | Le script pose sa propre session. Le présentateur doit être connecté à l'app dans son navigateur. |
