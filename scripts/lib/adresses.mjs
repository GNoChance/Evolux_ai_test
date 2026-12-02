/** Contrôle des adresses clés d'un déploiement Evolux (sans navigateur). */
import { normaliserAdresse } from './deploiement.mjs';

const PAGES = ['/', '/stock', '/reserver', '/reservations', '/demo-resto/'];

/**
 * @param {string} base
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<Array<{ chemin: string, ok: boolean, detail: string }>>}
 */
export async function verifierAdresses(base, fetchFn = fetch) {
  const racine = normaliserAdresse(base);
  const lire = async (chemin) => {
    try {
      return await fetchFn(`${racine}${chemin}`, { redirect: 'manual', cache: 'no-store' });
    } catch (e) {
      return { erreur: e instanceof Error ? (e.cause?.code ?? e.message) : String(e) };
    }
  };
  const resultats = [];

  for (const chemin of PAGES) {
    const r = await lire(chemin);
    resultats.push(r.erreur ? { chemin, ok: false, detail: `injoignable (${r.erreur})` } : { chemin, ok: r.status === 200, detail: `HTTP ${r.status}` });
  }

  // Sans barre finale : redirection serveur vers /demo-resto/, ou 200 (la route de l'app redirige dans le navigateur).
  const sansBarre = await lire('/demo-resto');
  if (sansBarre.erreur) resultats.push({ chemin: '/demo-resto', ok: false, detail: `injoignable (${sansBarre.erreur})` });
  else if (sansBarre.status >= 300 && sansBarre.status < 400) {
    const cible = sansBarre.headers.get('location') ?? '';
    const ok = new URL(cible, `${racine}/`).pathname === '/demo-resto/';
    resultats.push({ chemin: '/demo-resto', ok, detail: `redirige vers ${cible || '?'}` });
  } else resultats.push({ chemin: '/demo-resto', ok: sansBarre.status === 200, detail: sansBarre.status === 200 ? 'HTTP 200 (redirection par l’app)' : `HTTP ${sansBarre.status}` });

  const widget = await lire('/widget.js');
  if (widget.erreur) resultats.push({ chemin: '/widget.js', ok: false, detail: `injoignable (${widget.erreur})` });
  else {
    const type = widget.headers.get('content-type') ?? '';
    resultats.push({ chemin: '/widget.js', ok: widget.status === 200 && /javascript/.test(type), detail: `HTTP ${widget.status}, ${type || 'type inconnu'}` });
  }
  return resultats;
}
