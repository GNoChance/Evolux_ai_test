---
name: deployer
description: À utiliser quand on demande de mettre Evolux en ligne, déployer, publier en production, pousser main sur Vercel, ou « mets la dernière version en ligne ».
argument-hint: "(aucun)"
---

# /deployer — mettre `main` en ligne sur Vercel

Envoyer `main` sur GitHub **déploie la production** (https://evolux-ai-test.vercel.app) : action visible par tous. Ce skill met en ligne **`main` tel qu'il est**, après confirmation explicite, puis prouve que la production sert bien ce commit.

## Règles

1. **Jamais de `git push origin main` sans une confirmation donnée en réponse à la question de l'étape 4** (AskUserQuestion). « Mets en ligne », « vite », « vas-y » dits *avant* d'avoir vu la liste des commits ne comptent pas.
2. **On ne déploie que `main`.** Pas sur `main` → s'arrêter et le dire. Ne jamais fusionner une branche, rebaser ou forcer de soi-même : une fusion est une décision séparée.
3. **« En ligne » seulement quand `attendre:deploiement` a réussi.** Ni le push, ni le statut GitHub (le même commit a aussi un déploiement de prévisualisation) ne le prouvent.

## Étapes

1. **État** : `git branch --show-current` = `main` ; `git status --porcelain --untracked-files=no` vide ; `git fetch -q origin` ; `git log --oneline HEAD..origin/main` vide (sinon : en retard, s'arrêter) ; `git log --oneline origin/main..HEAD` non vide (sinon : rien à déployer, proposer `/verif-demo`).
2. **Contrôles locaux** — sous Windows, PowerShell depuis le chemin `C:\…` en **majuscule** (depuis `c:\` Vitest et Vite chargent des modules en double) : `npm test` puis `npm run build`. Un échec → s'arrêter, montrer la sortie.
3. **Résumé** : la liste `git log --oneline origin/main..HEAD`.
4. **Confirmation** (AskUserQuestion) : « Envoyer ces N commits en production sur evolux-ai-test.vercel.app ? » — options « Oui, mettre en ligne » / « Non ». Autre chose que oui → s'arrêter.
5. **Envoi** : `git push origin main` ; refus du serveur → s'arrêter (jamais `--force`). Noter `git rev-parse HEAD`.
6. **Attente** : `npm run attendre:deploiement -- <commit>` (sonde `version.json` toutes les 10 s, conclut après deux lectures de suite du commit, 6 min max). Échec → « pas encore en ligne », donner le dernier commit vu et le lien du déploiement (`gh api repos/{owner}/{repo}/commits/<commit>/statuses` si `gh` est là).
7. **Vérification** : appliquer `/verif-demo` sur la production.

## Compte rendu (5 lignes max)

En ligne ou non (commit court, durée) · verdict de `/verif-demo` · ce qui reste à faire.

## Pièges

| Pensée | Réalité |
|---|---|
| « L'utilisateur a dit mets en ligne, c'est une autorisation » | L'autorisation porte sur une liste de commits qu'il a vue. Montrer, demander, attendre la réponse. |
| « Je suis sur une branche, je fusionne dans main et je déploie » | Hors de ce skill. S'arrêter et proposer la fusion comme étape séparée. |
| « Vercel dit success, c'est en ligne » | Ce statut peut être celui de la prévisualisation. Seul `attendre:deploiement` fait foi. |
| « Les tests passent depuis Git Bash, c'est bon » | Depuis `c:\` minuscule ils échouent ou trompent. PowerShell, `Set-Location 'C:\…'`. |
| « Le push est refusé, un --force règle ça » | Le distant a bougé : s'arrêter et le signaler. |
