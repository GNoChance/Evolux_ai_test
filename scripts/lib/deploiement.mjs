/** Attente d'un déploiement : on sonde `version.json` jusqu'à y lire le commit attendu. */

export const PRODUCTION = 'https://evolux-ai-test.vercel.app';

/** @param {string} adresse */
export const normaliserAdresse = (adresse) => adresse.trim().replace(/\/+$/, '');

/** Même commit si l'un est le début de l'autre (casse ignorée), chacun d'au moins 7 caractères. */
export function memeCommit(a, b) {
  const x = String(a ?? '').trim().toLowerCase();
  const y = String(b ?? '').trim().toLowerCase();
  if (x.length < 7 || y.length < 7) return false;
  return x.startsWith(y) || y.startsWith(x);
}

/** Lit le commit servi par un site (lève si `version.json` est absent ou invalide). */
export async function lireVersionEnLigne(adresse, fetchFn = fetch) {
  const r = await fetchFn(`${normaliserAdresse(adresse)}/version.json?t=${Date.now()}`, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`version.json : HTTP ${r.status}`);
  const json = await r.json().catch(() => {
    throw new Error('réponse non JSON (version.json absent de ce déploiement)');
  });
  if (typeof json?.commit !== 'string') throw new Error('version.json sans commit');
  return json.commit;
}

/**
 * @param {{
 *   lire: () => Promise<string>, attendu: string, intervalleMs: number, delaiMaxMs: number, confirmations?: number,
 *   dormir?: (ms: number) => Promise<void>, maintenant?: () => number,
 *   surEssai?: (e: { essai: number, vu: string | null, erreur: string | null }) => void,
 * }} options
 * @returns {Promise<{ ok: boolean, vu: string | null, essais: number }>}
 */
export async function attendreVersion({ lire, attendu, intervalleMs, delaiMaxMs, confirmations = 2, dormir = (ms) => new Promise((r) => setTimeout(r, ms)), maintenant = Date.now, surEssai = () => {} }) {
  const debut = maintenant();
  let vu = null;
  let essais = 0;
  // Juste après la bascule, tous les serveurs de Vercel ne servent pas encore le nouveau commit :
  // on ne conclut qu'après `confirmations` lectures de suite du bon commit.
  let deSuite = 0;
  for (;;) {
    essais++;
    let erreur = null;
    try {
      vu = await lire();
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
    }
    surEssai({ essai: essais, vu: erreur ? null : vu, erreur });
    deSuite = !erreur && memeCommit(vu, attendu) ? deSuite + 1 : 0;
    if (deSuite >= confirmations) return { ok: true, vu, essais };
    if (maintenant() - debut >= delaiMaxMs) return { ok: false, vu, essais };
    await dormir(intervalleMs);
  }
}

/**
 * Compare le commit servi au commit attendu (null = rien à comparer, ex. build local).
 * @returns {{ ok: boolean, texte: string }}
 */
export function controleVersion(servi, attendu) {
  const court = (c) => String(c).slice(0, 7);
  if (!attendu) return { ok: true, texte: `commit en ligne : ${court(servi)} (aucun commit attendu fourni)` };
  if (memeCommit(servi, attendu)) return { ok: true, texte: `commit en ligne : ${court(servi)} = attendu` };
  return { ok: false, texte: `le site sert ${court(servi)}, attendu ${court(attendu)} : pas encore à jour` };
}

/** `[adresse] [--attendu <commit>]` → { adresse, attendu }. */
export function lireArguments(argv) {
  const args = [...argv];
  let attendu = null;
  const i = args.indexOf('--attendu');
  if (i !== -1) [, attendu] = args.splice(i, 2);
  return { adresse: normaliserAdresse(args[0] ?? PRODUCTION), attendu: attendu ?? null };
}
