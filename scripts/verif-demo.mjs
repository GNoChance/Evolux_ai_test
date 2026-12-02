#!/usr/bin/env node
/**
 * Vérification avant démo : version en ligne, adresses clés, puis parcours complet
 * (faux site → module de réservation → app → notification) dans un Chromium headless jetable.
 * Usage : npm run verif:demo -- [adresse] [--attendu <commit>]   (défaut : production, attendu = origin/main)
 * Codes de sortie : 0 prêt, 1 pas prêt, 2 prérequis manquant.
 * Aucun identifiant : la session de l'app est posée directement dans le navigateur jetable.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { verifierAdresses } from './lib/adresses.mjs';
import { controleVersion, lireArguments, lireVersionEnLigne, PRODUCTION } from './lib/deploiement.mjs';

const { adresse: base, attendu: attenduArg } = lireArguments(process.argv.slice(2));
const DOSSIER = 'verif-demo-out';
const DELAI = 15_000;
const NOM = 'Vérif démo';
const echecs = [];
const ok = (texte) => console.log(`  ✓ ${texte}`);
const ko = (texte) => {
  console.log(`  ✗ ${texte}`);
  echecs.push(texte);
};

/** Dernier commit de main sur GitHub (null si git est indisponible). */
function commitDeMain() {
  try {
    execFileSync('git', ['fetch', '-q', 'origin', 'main'], { stdio: 'ignore', timeout: 20_000 });
  } catch {
    /* hors ligne : on compare au dernier origin/main connu */
  }
  try {
    return execFileSync('git', ['rev-parse', 'origin/main'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

console.log(`Vérification de ${base}\n`);

// 1. Version
console.log('Version');
try {
  const commit = await lireVersionEnLigne(base);
  const v = controleVersion(commit, attenduArg ?? (base === PRODUCTION ? commitDeMain() : null));
  (v.ok ? ok : ko)(v.texte);
} catch (e) {
  console.log(`  ! version inconnue (${e.message}) — déploiement antérieur à version.json ?`);
}

// 2. Adresses
console.log('\nAdresses');
for (const c of await verifierAdresses(base)) (c.ok ? ok : ko)(`${c.chemin} — ${c.detail}`);

// 3. Parcours dans le navigateur
console.log('\nParcours de démo');
let playwright;
try {
  playwright = await import('playwright');
} catch {
  console.log('  Playwright n’est pas installé : lance `npm install`.');
  process.exit(2);
}
let navigateur;
try {
  navigateur = await playwright.chromium.launch();
} catch (e) {
  if (/Executable doesn't exist|playwright install/i.test(e.message)) {
    console.log('  Chromium manque. Installe-le une fois avec : npx playwright install chromium');
    process.exit(2);
  }
  throw e;
}

const contexte = await navigateur.newContext({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
await contexte.addInitScript(() => {
  localStorage.setItem('evolux.session', JSON.stringify({ email: 'verif-demo@exemple.invalid', depuis: new Date().toISOString() }));
});
const app = await contexte.newPage();
const site = await contexte.newPage();
let etape = 'ouverture';

/** Attend qu'une condition asynchrone devienne vraie (sans @playwright/test). */
async function attendre(condition, ms = DELAI) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await condition()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

try {
  etape = 'app';
  await app.goto(`${base}/reservations`);
  await app.getByRole('heading', { name: 'Réservations', level: 1 }).waitFor({ timeout: DELAI });
  ok('onglet Réservations ouvert dans l’app');

  etape = 'faux-site';
  await site.goto(`${base}/demo-resto/`);
  await site.getByRole('button', { name: 'Réserver une table' }).click({ timeout: DELAI });
  const module = site.frameLocator('iframe.evx-cadre');
  await module.getByText('Réserver une table').first().waitFor({ timeout: DELAI });
  ok('le bouton du faux site ouvre le module');

  etape = 'creneau';
  const jours = module.locator('button[aria-pressed][aria-label]');
  const creneauxLibres = module.locator('button[aria-pressed]:not([aria-label]):not([disabled])');
  let choisi = null;
  for (let i = 0; i < 8 && !choisi; i++) {
    await jours.nth(i).click();
    const trouve = await attendre(async () => (await creneauxLibres.count()) > 0, 3000);
    if (trouve) {
      const dernier = creneauxLibres.last();
      choisi = `${await jours.nth(i).getAttribute('aria-label')} à ${(await dernier.innerText()).trim()}`;
      await dernier.click();
    }
  }
  if (!choisi) throw new Error('aucun créneau libre sur les 8 prochains jours');
  ok(`créneau choisi : ${choisi}`);

  etape = 'reservation';
  await module.getByLabel('Nom').fill(NOM);
  await module.getByLabel('Téléphone').fill('06 00 00 00 00');
  await module.locator('button[type=submit]').click();
  await module.getByRole('heading', { name: 'Votre table est réservée' }).waitFor({ timeout: DELAI });
  ok('réservation confirmée');

  etape = 'fermeture';
  await module.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  if (!(await attendre(async () => (await site.locator('.evx-fond').count()) === 0, 5000))) throw new Error('la surcouche du module ne se ferme pas');
  ok('le module se ferme');

  etape = 'notification';
  const ticket = app.getByText('Nouvelle réservation').first();
  await ticket.waitFor({ timeout: DELAI });
  if (!(await app.getByText(NOM, { exact: false }).first().isVisible())) throw new Error(`la notification ne mentionne pas « ${NOM} »`);
  ok('notification « Nouvelle réservation » reçue dans l’app');

  etape = 'liste';
  await app.getByRole('button', { name: 'Voir' }).first().click();
  await app.waitForURL(/\/reservations\?jour=/, { timeout: DELAI });
  await app.locator('li', { hasText: NOM }).first().waitFor({ timeout: DELAI });
  ok('la réservation apparaît dans la liste du bon jour');
} catch (e) {
  ko(`parcours interrompu à l’étape « ${etape} » : ${e.message.split('\n')[0]}`);
  mkdirSync(DOSSIER, { recursive: true });
  await site.screenshot({ path: `${DOSSIER}/${etape}-faux-site.png` }).catch(() => {});
  await app.screenshot({ path: `${DOSSIER}/${etape}-app.png` }).catch(() => {});
  console.log(`    captures : ${DOSSIER}/${etape}-*.png`);
} finally {
  await navigateur.close();
}

// 4. Verdict
console.log('');
if (echecs.length) {
  console.log(`PAS PRÊT — ${echecs.length} problème(s) :`);
  for (const e of echecs) console.log(`  - ${e}`);
  process.exit(1);
}
console.log('PRÊT pour la démo.');
process.exit(0);
