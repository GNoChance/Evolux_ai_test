import { describe, expect, it } from 'vitest';
import { attendreVersion, memeCommit, normaliserAdresse } from './deploiement.mjs';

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
  it('réussit dès que le commit apparaît, même après une lecture en erreur', async () => {
    const vus = ['old0000', new Error('json'), 'b9bc330ffff'];
    const lire = async () => {
      const v = vus.shift();
      if (v instanceof Error) throw v;
      return v;
    };
    const r = await attendreVersion({ lire, attendu: 'b9bc330', intervalleMs: 10, delaiMaxMs: 1000, dormir: async () => {}, maintenant: horloge() });
    expect(r).toEqual({ ok: true, vu: 'b9bc330ffff', essais: 3 });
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
    expect(essais).toEqual([{ essai: 1, vu: 'b9bc330', erreur: null }]);
  });
});
