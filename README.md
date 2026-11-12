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
| `src/features/` | Accueil, Stock, Réception, Planning, HACCP |
| `src/app/` | Layout (white sidebar from 900 px, top bar and bottom bar on phone) and local session (`session.ts`) |

## Data

v1 is **local** (IndexedDB), with demo data loaded on first launch. Screens only talk to the `Services` interface (`src/data/services.ts`): to connect Supabase, write a second implementation of that interface.

DA source: PDF « Evolux-AI Direction Artistique 2026 » and Figma « Evolux PWA — DA Prune ».
