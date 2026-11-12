import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { servicesLocaux, type Services } from './services';

let n = 0;
let s: Services;
beforeEach(() => {
  reinitialiserConnexion();
  const nom = `test-${++n}-${Math.random().toString(36).slice(2)}`;
  s = servicesLocaux(() => ouvrirDB(nom));
});

const quantite = async (id: string) => (await s.stock.lister()).find((p) => p.id === id)?.quantite;

describe('stock.ajuster', () => {
  it('ne descend jamais sous 0', async () => {
    await s.stock.ajuster('p-farine', -5);
    expect(await quantite('p-farine')).toBe(0);
  });
  it('arrondit à 2 décimales', async () => {
    await s.stock.ajuster('p-farine', 1.23456);
    expect(await quantite('p-farine')).toBe(1.23);
  });
  it('produit inconnu : erreur', async () => {
    await expect(s.stock.ajuster('nope', 1)).rejects.toThrow('Produit introuvable');
  });
});

describe('reception.valider', () => {
  it('ajoute au stock uniquement les lignes conformes, puis statut controlee', async () => {
    const avantCreme = (await quantite('p-creme'))!;
    const avantBeurre = (await quantite('p-beurre'))!;
    const avantOeufs = (await quantite('p-oeufs'))!;
    const l = (await s.reception.obtenir('l-primeur'))!;
    expect(l.statut).toBe('attendue');
    const maintenant = new Date(2026, 10, 12, 15, 40);
    await s.reception.valider(
      'l-primeur',
      [
        { ...l.lignes[0]!, recu: 6, conforme: true },
        { ...l.lignes[1]!, recu: 3, conforme: false },
        { ...l.lignes[2]!, recu: 60, conforme: true },
        { ...l.lignes[3]!, conforme: true },
      ],
      'e-malik',
      maintenant,
    );
    expect(await quantite('p-creme')).toBe(avantCreme + 6);
    expect(await quantite('p-beurre')).toBe(avantBeurre);
    expect(await quantite('p-oeufs')).toBe(avantOeufs + 60);
    const apres = (await s.reception.obtenir('l-primeur'))!;
    expect(apres.statut).toBe('controlee');
    expect(apres.recuPar).toBe('e-malik');
    expect(apres.controleeA).toBe(maintenant.toISOString());
  });
  it('refuse une seconde validation sans toucher au stock', async () => {
    const l = (await s.reception.obtenir('l-primeur'))!;
    const lignes = l.lignes.map((x) => ({ ...x, recu: x.attendu, conforme: true }));
    await s.reception.valider('l-primeur', lignes, 'e-malik');
    const apres = (await quantite('p-creme'))!;
    await expect(s.reception.valider('l-primeur', lignes, 'e-malik')).rejects.toThrow('déjà contrôlée');
    expect(await quantite('p-creme')).toBe(apres);
  });
  it('livraison inconnue : erreur', async () => {
    await expect(s.reception.valider('nope', [], 'e-malik')).rejects.toThrow('Livraison introuvable');
  });
});

describe('haccp.enregistrer', () => {
  const releve = (jour: string) => ({ pointId: 'h-cf1', jour, valeur: 3, fait: true, par: 'e-camille' });
  const now = new Date(2026, 10, 12, 9, 0);

  it('refuse un jour futur', async () => {
    await expect(s.haccp.enregistrer(releve('2026-11-13'), now)).rejects.toThrow('jour futur');
    expect(await s.haccp.releves('2026-11-13')).toEqual([]);
  });
  it('accepte le jour même et le passé', async () => {
    await s.haccp.enregistrer(releve('2026-11-12'), now);
    await s.haccp.enregistrer(releve('2026-11-10'), now);
    const r = (await s.haccp.releves('2026-11-12')).filter((x) => x.pointId === 'h-cf1');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: 'h-cf1:2026-11-12', heure: now.toISOString() });
    expect((await s.haccp.releves('2026-11-10')).filter((x) => x.pointId === 'h-cf1')).toHaveLength(1);
  });
});

describe('equipe pointage', () => {
  const jour = '2020-01-15';
  const arrivee = new Date(2020, 0, 15, 9, 0);
  const depart = new Date(2020, 0, 15, 17, 0);

  it('pointerArrivee est idempotent', async () => {
    await s.equipe.pointerArrivee('e-sarah', arrivee);
    await s.equipe.pointerArrivee('e-sarah', new Date(2020, 0, 15, 10, 0));
    const p = await s.equipe.pointagesDuJour(jour);
    expect(p).toHaveLength(1);
    expect(p[0]?.arrivee).toBe(arrivee.toISOString());
    expect(p[0]?.depart).toBeUndefined();
  });
  it('pointerDepart renseigne le départ, une seule fois', async () => {
    await s.equipe.pointerArrivee('e-sarah', arrivee);
    await s.equipe.pointerDepart('e-sarah', depart);
    await s.equipe.pointerDepart('e-sarah', new Date(2020, 0, 15, 18, 0));
    const p = (await s.equipe.pointagesDuJour(jour))[0];
    expect(p?.depart).toBe(depart.toISOString());
  });
  it('pointerDepart sans arrivée ne crée rien', async () => {
    await s.equipe.pointerDepart('e-sarah', depart);
    expect(await s.equipe.pointagesDuJour(jour)).toEqual([]);
  });
});
