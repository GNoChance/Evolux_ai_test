import { describe, expect, it } from 'vitest';
import { HORS_APP } from './exclusions';

const exclu = (chemin: string) => HORS_APP.some((r) => r.test(chemin));

describe('pages servies hors de l’app (jamais remplacées par index.html)', () => {
  it('le faux site, avec ou sans barre finale', () => {
    expect(exclu('/demo-resto/')).toBe(true);
    expect(exclu('/demo-resto')).toBe(true);
    expect(exclu('/demo-resto/index.html')).toBe(true);
  });
  it('le script d’intégration', () => expect(exclu('/widget.js')).toBe(true));
  it('pas les routes de l’app', () => {
    for (const c of ['/', '/reserver', '/reservations', '/demo-restos', '/stock']) expect(exclu(c)).toBe(false);
  });
});
