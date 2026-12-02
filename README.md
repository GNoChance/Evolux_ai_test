# Evolux PWA

Restaurant management app (stock, deliveries, planning & clock-in, HACCP) as a PWA, built on the **Evolux « Prune »** DA, sober version aligned with the Evolux-AI software (light grey, white cards, prune as the only accent).

## Commands

```bash
npm install
npm run dev        # development (service worker disabled)
npm run build      # typecheck + production build + service worker
npm run preview    # serve the build at http://localhost:4173 (test the PWA here)
npm test           # unit tests (Vitest)
npm run icons      # regenerate the PWA icons from the monogram
```

## Structure

| Folder | Contents |
|---|---|
| `src/index.css` | DA tokens (colors, fonts, radii, animations) in the Tailwind v4 `@theme` |
| `src/design/` | UI components that mirror the Figma (Bouton, Badge, Ligne, Segmente, Feuille…) |
| `src/pwa/` | `usePWAInstall`, `usePWAUpdate`, toasts (notifications sobres) |
| `src/data/` | TS schemas, business rules (`rules.ts`), IndexedDB, services, demo data (`seed.ts`) |
| `src/features/` | Accueil, Service (order taking: tables, bar, kitchen), Stock, Réception, Planning, Réservations, HACCP, Chiffres, and the public booking module `/reserver` |
| `public/` | `widget.js` (embed script for the booking module) and `demo-resto/` (fake restaurant site for the demo) |
| `src/app/` | Layout (white sidebar from 900 px, top bar and bottom bar on phone) and local session (`session.ts`) |

## Data

v1 is **local** (IndexedDB), with demo data loaded on first launch. Screens only talk to the `Services` interface (`src/data/services.ts`): to connect Supabase, write a second implementation of that interface.

DA source: PDF « Evolux-AI Direction Artistique 2026 » and Figma « Evolux PWA — DA Prune ».

## Online booking demo

A booking module in the style of Zenchef: the restaurant pastes one line on its own site, and bookings arrive live in the **Réservations** tab.

```html
<script src="https://evolux-ai-test.vercel.app/widget.js" async></script>
```

Optional: `data-couleur="#a8462c"` (the restaurant's accent; ignored if white text on it would be hard to read) and `data-nom="Le Comptoir"`. The « Réservation par Evolux » signature always stays in Evolux colours.

The script adds a « Réserver une table » button that opens the form (`/reserver`) in an iframe. There is no server in this version: bookings are stored in the browser (IndexedDB), and tabs of the same browser keep each other up to date (BroadcastChannel). That is why the fake restaurant site is served by the app itself, at `/demo-resto/`.

Booking rules (constants in `src/data/reservations.ts`): lunch 12:00–13:30 and dinner 19:00–21:30 every 30 min, 40 / 60 covers; online 1–8 people, up to 30 days ahead, at least 1 h before; bookings taken by phone in the app can go beyond these limits (with a warning when a service is overbooked).

**Pre-demo checklist**

1. Open https://evolux-ai-test.vercel.app/demo-resto/ (or http://localhost:4173/demo-resto/ after `npm run build && npm run preview`).
2. In **another tab of the same browser**, open `/reservations` and sign in with the usual access.
3. On the fake site, click « Réserver une table », pick a time, enter a name and a phone number, and book.
4. In the app: a « Nouvelle réservation » notification appears, and the booking shows up in the list with the « Nouvelle » badge and the updated covers gauge.
5. If this browser had already opened Evolux before this version went live, the first visit to `/demo-resto/` may show Evolux (sign-in or home page) instead of Le Comptoir: the old version is still cached. Wait about 5 seconds, then **type the `/demo-resto/` address again** (reloading is not enough if the address changed to `/connexion`). Checked locally: the second visit shows the new version.
6. If a « Mise à jour bloquée » message appears, an old Evolux tab is still open: close it, then reload.

Limit: a booking only exists in the browser where it was made. Moving to Supabase is the next step to take bookings from a phone.

On Windows, run `npm test` and `npm run dev` from a path with an upper-case drive letter (`C:\…`): from a lower-case `c:\…` path, Vite and Vitest load some modules twice.

## Deploy and demo checks

Every build publishes `version.json` (`{ commit, construitLe }`), so you can tell which commit a site really serves.

```bash
npm run verif:demo                                # production: served commit = origin/main, key addresses, full booking journey (headless Chromium)
npm run verif:demo -- http://localhost:4173       # a local build (after npm run build && npm run preview)
npm run verif:demo -- <url> --attendu <commit>    # also fail if the site does not serve this commit
npm run attendre:deploiement -- <commit> [url]    # wait until the site serves this commit, read twice in a row (6 min max)
```

The first time, install the browser once: `npx playwright install chromium`. `verif:demo` exits 0 (ready), 1 (not ready, screenshots in `verif-demo-out/`) or 2 (missing prerequisite). It never uses real credentials, and its test booking lives only in its throwaway browser.

## Claude Code tooling

Versioned in `.claude/` and shared by the team. After pulling changes to it, restart Claude Code: agent definitions are loaded when a session starts.

| | Use it to |
|---|---|
| `/deployer` | Put `main` online: checks, list of commits, **asks for confirmation**, push, wait for production to serve the commit, then `/verif-demo`. Only deploys `main`; never merges a branch on its own. |
| `/verif-demo` | Ready / not ready verdict before showing Evolux, plus what to tell the presenter. |
| `/brainstorm` | Product idea debate: `lead-tech-idees` proposes, `avocat-du-diable` critiques, top 3. |
| `sonnet-dev` · `opus-expert` · `haiku-rapide` | Build code · hard bugs and architecture · small well-scoped tasks. |
| `fable-createur` | UI copy, error messages, invented demo data, demo pages. |
## Livrables mission

Documents de la mission Evolux.AI « Prise de commande et stocks » (dossier `docs/`) :

- [`docs/parcours-commande.md`](docs/parcours-commande.md) : parcours de prise de commande, écran par écran, statuts et liaison avec les stocks.
- [`docs/stocks.md`](docs/stocks.md) : journal des mouvements, comptage et pertes, alertes, coût matière, commande suggérée.
- [`docs/schema-salle-bar-cuisine-stocks.md`](docs/schema-salle-bar-cuisine-stocks.md) : schéma global (flowchart et diagramme de séquence).
