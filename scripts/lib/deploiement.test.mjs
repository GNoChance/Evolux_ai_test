import { describe, expect, it } from 'vitest';
import { attendreVersion, controleVersion, lireArguments, memeCommit, normaliserAdresse, PRODUCTION } from './deploiement.mjs';

const horloge = () => {
  let t = 0;
  return () => (t += 10);
};

describe('memeCommit', () => {
  it('préfixe dans un sens ou l’autre, casse ignorée, 7 caractères minimum', () => {
    expect(memeCommit('b9bc330', 'b9bc330aaaa')).toBe(true);
    expect(memeCommit('b9bc330aaaa', 'b9bc330')).toBe(true);
    expect(memeCommit('B9BC330', 'b9bc330')).toBe(true);
    expect(memeCommit('b9bc', 'b9bc330')).toBe(false);
    expect(memeCommit('aaaaaaa', 'bbbbbbb')).toBe(false);
  });
});

it('normaliserAdresse retire la barre finale', () => {
  expect(normaliserAdresse('https://x.app/')).toBe('https://x.app');
  expect(normaliserAdresse('https://x.app')).toBe('https://x.app');
});

describe('attendreVersion', () => {
  it('réussit quand le commit est lu deux fois de suite, même après une lecture en erreur', async () => {
    const vus = ['old0000', new Error('json'), 'b9bc330ffff', 'b9bc330ffff'];
    const lire = async () => {
      const v = vus.shift();
      if (v instanceof Error) throw v;
      return v;
    };
    const r = await attendreVersion({ lire, attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 1000, dormir: async () => {}, maintenant: horloge() });
    expect(r).toEqual({ ok: true, vu: 'b9bc330ffff', essais: 4 });
  });
  it('un retour à l’ancien commit (serveur pas encore à jour) remet le compte à zéro', async () => {
    const vus = ['b9bc330ffff', 'old0000', 'b9bc330ffff', 'b9bc330ffff'];
    const r = await attendreVersion({ lire: async () => vus.shift(), attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 1000, dormir: async () => {}, maintenant: horloge() });
    expect(r).toEqual({ ok: true, vu: 'b9bc330ffff', essais: 4 });
  });
  it('une erreur de lecture entre deux bonnes lectures remet aussi le compte à zéro', async () => {
    const vus = ['b9bc330ffff', new Error('réseau'), 'b9bc330ffff', 'b9bc330ffff'];
    const lire = async () => {
      const v = vus.shift();
      if (v instanceof Error) throw v;
      return v;
    };
    const r = await attendreVersion({ lire, attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 1000, dormir: async () => {}, maintenant: horloge() });
    expect(r.essais).toBe(4);
  });
  it('échoue au délai ; vu reste null si rien n’a pu être lu', async () => {
    const r = await attendreVersion({ lire: async () => { throw new Error('404'); }, attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 30, dormir: async () => {}, maintenant: horloge() });
    expect(r.ok).toBe(false);
    expect(r.vu).toBeNull();
  });
  it('échoue au délai en gardant le dernier commit vu', async () => {
    const r = await attendreVersion({ lire: async () => 'old0000', attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 30, dormir: async () => {}, maintenant: horloge() });
    expect(r).toMatchObject({ ok: false, vu: 'old0000' });
  });
  it('appelle surEssai à chaque lecture', async () => {
    const essais = [];
    await attendreVersion({ lire: async () => 'b9bc330', attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 100, dormir: async () => {}, maintenant: horloge(), surEssai: (e) => essais.push(e) });
    expect(essais).toEqual([{ essai: 1, vu: 'b9bc330', erreur: null }, { essai: 2, vu: 'b9bc330', erreur: null }]);
  });
});

describe('controleVersion', () => {
  it('commit servi = commit attendu → ok', () => {
    const r = controleVersion('67cc3792f76bc13e6cb57b3cede0c1fa0f06258f', '67cc379');
    expect(r.ok).toBe(true);
    expect(r.texte).toContain('67cc379');
  });
  it('ancien commit servi → pas ok, dit lequel est servi et lequel est attendu', () => {
    const r = controleVersion('b9bc3305d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6', '67cc3792f76bc13e6cb57b3cede0c1fa0f06258f');
    expect(r.ok).toBe(false);
    expect(r.texte).toContain('b9bc330');
    expect(r.texte).toContain('67cc379');
  });
  it('sans commit attendu → ok, en le signalant', () => {
    const r = controleVersion('b9bc3305d1e2f3a4', null);
    expect(r.ok).toBe(true);
    expect(r.texte).toMatch(/aucun commit attendu/);
  });
});

describe('lireArguments', () => {
  it('adresse et --attendu', () => {
    expect(lireArguments(['http://localhost:4173/', '--attendu', 'abc1234'])).toEqual({ adresse: 'http://localhost:4173', attendu: 'abc1234' });
  });
  it('rien → production, pas de commit attendu', () => {
    expect(lireArguments([])).toEqual({ adresse: PRODUCTION, attendu: null });
  });
  it('--attendu seul → production', () => {
    expect(lireArguments(['--attendu', 'abc1234'])).toEqual({ adresse: PRODUCTION, attendu: 'abc1234' });
  });
});
