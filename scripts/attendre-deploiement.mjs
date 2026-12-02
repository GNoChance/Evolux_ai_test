#!/usr/bin/env node
/**
 * Attend que le site serve un commit donné (lu dans /version.json).
 * Usage : npm run attendre:deploiement -- <commit> [adresse]
 * Codes de sortie : 0 en ligne, 1 délai dépassé, 2 usage.
 */
import { attendreVersion, lireVersionEnLigne, normaliserAdresse, PRODUCTION } from './lib/deploiement.mjs';

const [attendu, adresseArg] = process.argv.slice(2);
if (!attendu) {
  console.error('Usage : npm run attendre:deploiement -- <commit> [adresse]');
  process.exit(2);
}
const adresse = normaliserAdresse(adresseArg ?? PRODUCTION);
const delaiMaxMs = Number(process.env.EVOLUX_ATTENTE_MAX_MS ?? 6 * 60_000);
const court = (c) => (c ? c.slice(0, 7) : '—');

console.log(`Attente de ${court(attendu)} sur ${adresse} (max ${Math.round(delaiMaxMs / 1000)} s)…`);
const debut = Date.now();
const r = await attendreVersion({
  lire: () => lireVersionEnLigne(adresse),
  attendu,
  intervalleMs: 10_000,
  delaiMaxMs,
  surEssai: ({ essai, vu, erreur }) => console.log(`  essai ${essai} : ${erreur ? `version introuvable (${erreur})` : `en ligne ${court(vu)}`}`),
});
const duree = Math.round((Date.now() - debut) / 1000);
if (r.ok) {
  console.log(`✓ ${court(attendu)} est en ligne sur ${adresse} (${duree} s).`);
  process.exit(0);
}
console.log(`✗ Délai dépassé après ${duree} s : ${r.vu ? `le site sert encore ${court(r.vu)}` : 'version introuvable'}.`);
process.exit(1);
