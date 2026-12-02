# Outillage Claude Evolux — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tasks 4 and 5 also require superpowers:writing-skills.

**Goal:** Agents et `/brainstorm` réécrits pour Evolux, plus `/deployer` et `/verif-demo` adossés à des scripts versionnés (version publiée, attente du déploiement, parcours Playwright).

**Architecture:** Le build émet `version.json` (commit). Deux scripts Node (`attendre-deploiement.mjs`, `verif-demo.mjs`) s'appuient sur une petite bibliothèque testée (`scripts/lib/`). Les skills `.claude/skills/*/SKILL.md` enchaînent les commandes, demandent confirmation et interprètent les sorties.

**Tech Stack:** Node 24 (ESM, `fetch` natif), Vite 8 plugin, Playwright 1.x (`playwright`, Chromium), Vitest 5, Claude Code skills/agents (Markdown + frontmatter).

**Spec:** [docs/superpowers/specs/2026-12-02-outillage-claude-design.md](../specs/2026-12-02-outillage-claude-design.md)

## Global Constraints

- Branche `feat/outillage-claude`. Une seule nouvelle dépendance : `playwright` (devDependency).
- Tests et build sous Windows depuis `C:\…` majuscule (PowerShell `Set-Location 'C:\Users\…'`).
- Production par défaut : `https://evolux-ai-test.vercel.app`. Attente max du déploiement : 6 min, sondage toutes les 10 s.
- Jamais d'identifiants : la session de l'app est posée via `localStorage['evolux.session']`.
- `/deployer` n'envoie **jamais** `main` sans confirmation explicite (AskUserQuestion).
- Sorties et textes en français ; scripts en code de sortie 0 (ok) / 1 (échec) / 2 (usage ou prérequis manquant).
- Aucun chemin propre à un poste dans les fichiers versionnés.
- Commits terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Version absente ou JSON invalide en ligne** (ancien déploiement sans `version.json`, page HTML renvoyée) → `attendre` continue de sonder sans planter, et l'échec final dit « version introuvable ». Test tâche 2.
2. **Commit court vs long** (`b9bc330` vs SHA complet) → correspondance par préfixe dans les deux sens, minimum 7 caractères. Test tâche 2.
3. **Aucun créneau libre sur le premier jour** (soir tard) → le parcours passe au jour suivant jusqu'à J+7, sinon échec explicite. Vérification tâche 3 (lancement réel le soir ou jour forcé).
4. **Chromium pas installé** → message avec `npx playwright install chromium`, code 2, pas d'installation silencieuse. Vérification tâche 3.
5. **Adresse avec barre finale** (`https://…/`) → normalisée, pas de `//` dans les URL testées. Test tâche 3.

---

### Task 1: `version.json` au build

**Files:**
- Create: `scripts/lib/version.mjs`, `scripts/lib/version.test.mjs`
- Modify: `vite.config.ts` (plugin)

**Interfaces:**
- Produces: `infosVersion({ env, gitHead, maintenant }): { commit: string, construitLe: string }` — `env.VERCEL_GIT_COMMIT_SHA` sinon `gitHead()` (peut lever → ignoré) sinon `'inconnu'` ; `construitLe = maintenant.toISOString()`.
- Produces: `pluginVersion(): Plugin` (Vite) — `generateBundle` émet `version.json` (`this.emitFile({ type: 'asset', fileName: 'version.json', source })`).

- [ ] **Step 1: Failing tests**

```js
it('préfère le commit Vercel', () => expect(infosVersion({ env: { VERCEL_GIT_COMMIT_SHA: 'abc1234def' }, gitHead: () => 'zzz', maintenant: new Date('2026-12-02T10:00:00Z') })).toEqual({ commit: 'abc1234def', construitLe: '2026-12-02T10:00:00.000Z' }));
it('sinon git', () => expect(infosVersion({ env: {}, gitHead: () => 'f00ba12\n', maintenant: new Date(0) }).commit).toBe('f00ba12'));
it('sinon inconnu', () => expect(infosVersion({ env: {}, gitHead: () => { throw new Error('pas de git'); }, maintenant: new Date(0) }).commit).toBe('inconnu'));
```
- [ ] **Step 2:** `npx vitest run scripts/lib/version.test.mjs` → FAIL (module introuvable).
- [ ] **Step 3:** Implémenter `version.mjs` (`gitHead` par défaut : `execSync('git rev-parse HEAD')`), brancher `pluginVersion()` dans `plugins` de `vite.config.ts`.
- [ ] **Step 4:** tests PASS ; `npm run build` puis `dist/version.json` contient le SHA de `git rev-parse HEAD` ; `dist/sw.js` ne mentionne pas `version.json`.
- [ ] **Step 5: Commit** `feat(outillage): version.json publié au build`

### Task 2: attendre le déploiement

**Files:**
- Create: `scripts/lib/deploiement.mjs`, `scripts/lib/deploiement.test.mjs`, `scripts/attendre-deploiement.mjs`
- Modify: `package.json` (script `attendre:deploiement`)

**Interfaces:**
- Produces: `PRODUCTION = 'https://evolux-ai-test.vercel.app'`, `normaliserAdresse(a: string): string` (retire la barre finale).
- Produces: `memeCommit(a: string, b: string): boolean` — préfixe dans un sens ou l'autre, les deux ≥ 7 caractères, insensible à la casse.
- Produces: `attendreVersion({ lire, attendu, intervalleMs, delaiMaxMs, dormir, maintenant }): Promise<{ ok: boolean, vu: string | null, essais: number }>` — `lire()` renvoie le commit en ligne ou lève ; une erreur compte comme « pas encore ».

- [ ] **Step 1: Failing tests**

```js
it('memeCommit', () => { expect(memeCommit('b9bc330', 'b9bc330aaaa')).toBe(true); expect(memeCommit('B9BC330', 'b9bc330')).toBe(true); expect(memeCommit('b9bc', 'b9bc330')).toBe(false); expect(memeCommit('aaaaaaa', 'bbbbbbb')).toBe(false); });
it('normaliserAdresse', () => expect(normaliserAdresse('https://x.app/')).toBe('https://x.app'));
it('réussit dès que le commit apparaît', async () => {
  const vus = ['old0000', new Error('json'), 'b9bc330ffff'];
  const r = await attendreVersion({ lire: async () => { const v = vus.shift(); if (v instanceof Error) throw v; return v; }, attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 1000, dormir: async () => {}, maintenant: (() => { let t = 0; return () => (t += 10); })() });
  expect(r).toEqual({ ok: true, vu: 'b9bc330ffff', essais: 3 });
});
it('échoue au délai, garde le dernier vu (null si jamais lu)', async () => {
  const r = await attendreVersion({ lire: async () => { throw new Error('404'); }, attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 30, dormir: async () => {}, maintenant: (() => { let t = 0; return () => (t += 10); })() });
  expect(r.ok).toBe(false); expect(r.vu).toBeNull();
});
```
- [ ] **Step 2:** FAIL. **Step 3:** implémenter ; `attendre-deploiement.mjs <commit> [adresse]` lit `<adresse>/version.json` avec `cache: 'no-store'` et `?t=<horodatage>`, affiche une ligne par essai (`… en ligne : <commit court>`), message final, code 0/1 ; sans commit → usage, code 2.
- [ ] **Step 4:** tests PASS ; `node scripts/attendre-deploiement.mjs inconnu1234 https://evolux-ai-test.vercel.app` (avec délai réduit via variable `EVOLUX_ATTENTE_MAX_MS=20000`) se termine en échec propre « version introuvable » (la prod n'a pas encore `version.json`).
- [ ] **Step 5: Commit** `feat(outillage): attente du déploiement par version.json`

### Task 3: `verif:demo` (adresses + parcours Playwright)

**Files:**
- Create: `scripts/lib/adresses.mjs`, `scripts/lib/adresses.test.mjs`, `scripts/verif-demo.mjs`
- Modify: `package.json` (devDependency `playwright`, script `verif:demo`), `.gitignore` (`verif-demo-out/`)

**Interfaces:**
- Consumes: `PRODUCTION`, `normaliserAdresse` (tâche 2).
- Produces: `CONTROLES` (liste `{ chemin, attendu }`) et `verifierAdresses(base, fetchFn): Promise<Array<{ chemin, ok, detail }>>` — 200 pour `/`, `/stock`, `/reserver`, `/reservations`, `/demo-resto/` ; `/widget.js` 200 + `content-type` JavaScript ; `/demo-resto` : redirection 3xx vers `/demo-resto/` **ou** 200 (la route de l'app redirige côté navigateur) — noté « ok (redirection côté app) ».

- [ ] **Step 1: Failing tests** (fetch factice renvoyant `{ status, headers: new Headers(...) , url }`)

```js
it('tout va bien', async () => { const r = await verifierAdresses('https://x.app/', fauxFetch({})); expect(r.every((c) => c.ok)).toBe(true); expect(r.map((c) => c.chemin)).toContain('/widget.js'); });
it('404 sur /reserver', async () => expect((await verifierAdresses('https://x.app', fauxFetch({ '/reserver': 404 }))).find((c) => c.chemin === '/reserver').ok).toBe(false));
it('widget servi en HTML = échec', async () => expect((await verifierAdresses('https://x.app', fauxFetch({ '/widget.js': [200, 'text/html'] }))).find((c) => c.chemin === '/widget.js').ok).toBe(false));
it('pas de double barre', async () => { const vus = []; await verifierAdresses('https://x.app/', fauxFetch({}, vus)); expect(vus.every((u) => !u.includes('.app//'))).toBe(true); });
```
- [ ] **Step 2:** FAIL. **Step 3:** implémenter `adresses.mjs` (`redirect: 'manual'`).
- [ ] **Step 4:** `npm i -D playwright@1` ; écrire `verif-demo.mjs [adresse]` :
  1. version (`version.json`, avertissement si absent) ; 2. `verifierAdresses` ; 3. parcours : `chromium.launch()` (si échec « Executable doesn't exist » → message `npx playwright install chromium`, code 2), contexte neuf, `addInitScript` qui pose `evolux.session`, page A `/reservations`, page B `/demo-resto/`, clic « Réserver une table », dans `frameLocator('iframe')` : jours de la bande un par un (max 8) jusqu'à un créneau activé, cliquer le **dernier** activé, remplir Nom « Vérif démo » / Téléphone « 06 00 00 00 00 », réserver, attendre « Votre table est réservée », « Fermer » → surcouche disparue ; page A : ticket « Nouvelle réservation » contenant « Vérif démo », clic « Voir », ligne « Vérif démo » visible. Délai par étape 15 s.
  4. verdict `PRÊT pour la démo` / `PAS PRÊT`, capture `verif-demo-out/<étape>.png` en cas d'échec, code 0/1.
- [ ] **Step 5:** tests PASS ; `npx playwright install chromium` ; `npm run verif:demo` (prod) → PRÊT ; `npm run build && npm run preview` puis `npm run verif:demo -- http://localhost:4173` → PRÊT ; couper le preview et relancer → PAS PRÊT, code 1.
- [ ] **Step 6: Commit** `feat(outillage): verif:demo (adresses + parcours Playwright)`

### Task 4: skills `/deployer` et `/verif-demo`

**Files:**
- Create: `.claude/skills/deployer/SKILL.md`, `.claude/skills/verif-demo/SKILL.md`

**Interfaces:**
- Consumes: `npm test`, `npm run build`, `npm run attendre:deploiement -- <sha>`, `npm run verif:demo -- [adresse]`.

- [ ] **Step 1:** Charger superpowers:writing-skills ; écrire les deux SKILL.md (frontmatter `name`, `description` déclencheuse en français — « mettre en ligne », « déployer », « vérifier avant la démo » —, `argument-hint`), étapes exactes de la spec (sections « Skill `/deployer` » et « Skill `/verif-demo` »), commandes Windows `C:\` rappelées, `AskUserQuestion` obligatoire avant `git push origin main`, compte rendu ≤ 5 lignes, pièges connus.
- [ ] **Step 2: Vérifier** — lancer `/verif-demo` (sur la prod) dans cette session : verdict rendu conforme ; dérouler `/deployer` à blanc jusqu'à la question de confirmation (sur la branche de travail il doit s'arrêter à l'étape 1 « pas sur main » — vérifier ce refus).
- [ ] **Step 3: Commit** `feat(outillage): skills /deployer et /verif-demo`

### Task 5: agents et `/brainstorm` réécrits pour Evolux

**Files:**
- Modify (réécriture complète) : `.claude/skills/brainstorm/SKILL.md`, `.claude/agents/{lead-tech-idees,avocat-du-diable,sonnet-dev,opus-expert,haiku-rapide,fable-createur}.md`

- [ ] **Step 1:** Réécrire selon le tableau « Agents et `/brainstorm` adaptés » de la spec ; garder `name` et `model` de chaque frontmatter ; descriptions en français centrées Evolux ; bloc « Économie de tokens » conservé avec la liste de fichiers à ne pas lire : `package-lock.json`, `dist/`, `dev-dist/`, `public/icons/`, `verif-demo-out/`, `node_modules/`.
- [ ] **Step 2: Vérifier** — `grep -riE "supabase|chibi|soirée|dédé|quiz|planche|tenue|match" .claude/` ne renvoie que des mentions voulues (Supabase comme piste future dans `opus-expert`). Lancer `/brainstorm` sur un petit sujet (« idées pour la page Accueil ») et vérifier que les deux agents répondent au format, côté Evolux.
- [ ] **Step 3: Commit** `feat(outillage): agents et /brainstorm adaptés à Evolux`

### Task 6: README et fin

**Files:**
- Modify: `README.md` (section « Claude tooling » : agents, `/brainstorm`, `/deployer`, `/verif-demo`, `npm run verif:demo`, `npm run attendre:deploiement`, premier lancement `npx playwright install chromium`)

- [ ] **Step 1:** README. **Step 2:** `npm test` (tout PASS), `npm run build`, `npm run verif:demo` (prod) → PRÊT. **Step 3: Commit** `docs(outillage): README`. **Step 4:** S'arrêter : fusion dans `main` et mise en ligne seulement sur feu vert (ce sera le premier `/deployer`).
