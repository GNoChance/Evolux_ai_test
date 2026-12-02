import { describe, expect, it } from 'vitest';
import { verifierAdresses } from './adresses.mjs';

/** fetch factice : par défaut tout va bien ; `reponses[chemin]` = statut ou [statut, content-type, location]. */
function fauxFetch(reponses = {}, vus = []) {
  return async (url) => {
    vus.push(url);
    const chemin = new URL(url).pathname;
    const defaut = chemin === '/widget.js' ? [200, 'application/javascript'] : chemin === '/demo-resto' ? [307, 'text/plain', '/demo-resto/'] : [200, 'text/html'];
    const r = reponses[chemin] ?? defaut;
    const [status, type, location] = Array.isArray(r) ? r : [r, 'text/html'];
    const headers = new Headers({ 'content-type': type });
    if (location) headers.set('location', location);
    return { status, ok: status >= 200 && status < 300, headers };
  };
}

describe('verifierAdresses', () => {
  it('tout va bien', async () => {
    const r = await verifierAdresses('https://x.app/', fauxFetch());
    expect(r.every((c) => c.ok)).toBe(true);
    expect(r.map((c) => c.chemin)).toEqual(['/', '/stock', '/reserver', '/reservations', '/demo-resto/', '/demo-resto', '/widget.js']);
  });
  it('404 sur /reserver', async () => {
    const r = await verifierAdresses('https://x.app', fauxFetch({ '/reserver': 404 }));
    expect(r.find((c) => c.chemin === '/reserver').ok).toBe(false);
  });
  it('widget servi en HTML = échec', async () => {
    const r = await verifierAdresses('https://x.app', fauxFetch({ '/widget.js': [200, 'text/html'] }));
    expect(r.find((c) => c.chemin === '/widget.js').ok).toBe(false);
  });
  it('/demo-resto : 200 accepté (redirection par l’app), redirection ailleurs refusée', async () => {
    expect((await verifierAdresses('https://x.app', fauxFetch({ '/demo-resto': 200 }))).find((c) => c.chemin === '/demo-resto').ok).toBe(true);
    expect((await verifierAdresses('https://x.app', fauxFetch({ '/demo-resto': [307, 'text/plain', '/connexion'] }))).find((c) => c.chemin === '/demo-resto').ok).toBe(false);
  });
  it('erreur réseau = échec, sans planter', async () => {
    const r = await verifierAdresses('https://x.app', async () => { throw new Error('ECONNREFUSED'); });
    expect(r.every((c) => !c.ok && c.detail.includes('ECONNREFUSED'))).toBe(true);
  });
  it('pas de double barre dans les adresses', async () => {
    const vus = [];
    await verifierAdresses('https://x.app/', fauxFetch({}, vus));
    expect(vus.every((u) => !u.includes('.app//'))).toBe(true);
  });
});
