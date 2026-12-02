import { useState } from 'react';
import { services, type ResultatComptage } from '@/data/services';
import { useData } from '@/data/useData';
import { heureDe, nombre, prix } from '@/data/rules';
import { MOTIFS_PERTE, TYPES_MOUVEMENT, ZONES, type MotifPerte, type Produit } from '@/data/schemas';
import { Badge, Bouton, cn, Segmente, Squelette } from '@/design/ui';
import { Feuille } from '@/design/Feuille';
import { useRetours } from '@/pwa/Ticket';

const lire = (v: string) => Number(v.replace(',', '.'));
const signe = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + nombre(Math.abs(n));
const CHAMP = 'tabular h-14 w-full min-w-0 rounded-field bg-surface text-center text-[1.75rem] font-semibold ring-1 ring-inset ring-line-strong outline-none focus:ring-2 focus:ring-prune';

/** Comptage physique. Le stock théorique n'est dévoilé qu'après la saisie, pour ne pas influencer le compte. */
export function CompterFeuille({ produit, onFermer }: { produit: Produit | null; onFermer: () => void }) {
  const [valeur, setValeur] = useState('');
  const [resultat, setResultat] = useState<ResultatComptage | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const { notifier } = useRetours();
  const n = lire(valeur);
  const valide = valeur !== '' && Number.isFinite(n) && n >= 0;

  const enregistrer = async () => {
    if (!produit || !valide) return;
    try {
      const r = await services.stock.compter(produit.id, n);
      setResultat(r);
      notifier({ type: 'valide', titre: 'Comptage enregistré', texte: `${produit.nom} : ${nombre(r.compte)} ${produit.unite}` });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Comptage impossible.');
    }
  };

  return (
    <Feuille
      ouverte={!!produit}
      onFermer={onFermer}
      surtitre={produit ? ZONES[produit.zone] : ''}
      titre={produit ? `Compter : ${produit.nom}` : ''}
      pied={resultat ? <Bouton plein taille="l" onClick={onFermer}>Terminer</Bouton> : <Bouton plein taille="l" onClick={enregistrer} disabled={!valide}>Enregistrer le comptage</Bouton>}
    >
      {produit && !resultat && (
        <form onSubmit={(e) => { e.preventDefault(); void enregistrer(); }} className="space-y-3 pt-2">
          <label htmlFor="compte" className="block text-[0.8125rem] font-semibold text-muted">Quantité réellement présente ({produit.unite})</label>
          <input id="compte" inputMode="decimal" value={valeur} onChange={(e) => setValeur(e.target.value.replace(/[^0-9.,]/g, ''))} className={CHAMP} placeholder="0" />
          <p className="text-sm text-muted">Compte ce que tu vois, puis valide : l'écart avec le stock de l'application s'affiche ensuite.</p>
          {erreur && <p role="alert" className="text-sm text-brique">{erreur}</p>}
        </form>
      )}
      {produit && resultat && (
        <div className="space-y-4 pt-2" aria-live="polite">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-field bg-craie/5 p-3">
              <p className="text-sm text-muted">Stock théorique</p>
              <p className="tabular text-xl font-semibold">{nombre(resultat.theorique)} {produit.unite}</p>
            </div>
            <div className="rounded-field bg-craie/5 p-3">
              <p className="text-sm text-muted">Compté</p>
              <p className="tabular text-xl font-semibold">{nombre(resultat.compte)} {produit.unite}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {resultat.ecart === 0 ? (
              <Badge ton="conforme">Aucun écart</Badge>
            ) : (
              <Badge ton="alerte">Écart {signe(resultat.ecart)} {produit.unite} · {signe(resultat.ecartEuros)} € HT</Badge>
            )}
          </div>
          <p className="text-sm text-muted">Le stock a été recalé sur le comptage et l'écart est inscrit au journal.</p>
        </div>
      )}
    </Feuille>
  );
}

/** Perte déclarée : casse, DLC, repas du personnel, offert, autre. */
export function PerteFeuille({ produit, onFermer }: { produit: Produit | null; onFermer: () => void }) {
  const [valeur, setValeur] = useState('');
  const [motif, setMotif] = useState<MotifPerte>('casse');
  const [erreur, setErreur] = useState<string | null>(null);
  const { notifier } = useRetours();
  const n = lire(valeur);
  const valide = valeur !== '' && Number.isFinite(n) && n > 0;

  const enregistrer = async () => {
    if (!produit || !valide) return;
    try {
      await services.stock.declarerPerte(produit.id, n, motif);
      notifier({ type: 'valide', titre: 'Perte enregistrée', texte: `${produit.nom} : −${nombre(n)} ${produit.unite} (${MOTIFS_PERTE[motif].toLocaleLowerCase('fr')})` });
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Déclaration impossible.');
    }
  };

  return (
    <Feuille
      ouverte={!!produit}
      onFermer={onFermer}
      surtitre={produit ? ZONES[produit.zone] : ''}
      titre={produit ? `Déclarer une perte : ${produit.nom}` : ''}
      pied={<Bouton plein taille="l" onClick={enregistrer} disabled={!valide}>Déclarer la perte</Bouton>}
    >
      {produit && (
        <form onSubmit={(e) => { e.preventDefault(); void enregistrer(); }} className="space-y-4 pt-2">
          <label htmlFor="perte" className="block text-[0.8125rem] font-semibold text-muted">Quantité perdue ({produit.unite})</label>
          <input id="perte" inputMode="decimal" value={valeur} onChange={(e) => setValeur(e.target.value.replace(/[^0-9.,]/g, ''))} className={CHAMP} placeholder="0" />
          <div className="space-y-2">
            <p className="text-[0.8125rem] font-semibold text-muted">Motif</p>
            <Segmente<MotifPerte> label="Motif de la perte" valeur={motif} onChange={setMotif} options={(Object.entries(MOTIFS_PERTE) as Array<[MotifPerte, string]>).map(([valeur, label]) => ({ valeur, label }))} />
          </div>
          <p className="text-sm text-muted">En stock : {nombre(produit.quantite)} {produit.unite}. Valeur estimée : {valide ? prix(n * produit.prixAchat) : '—'} HT.</p>
          {erreur && <p role="alert" className="text-sm text-brique">{erreur}</p>}
        </form>
      )}
    </Feuille>
  );
}

/** Derniers mouvements d'un produit (journal). */
export function HistoriqueFeuille({ produit, onFermer }: { produit: Produit | null; onFermer: () => void }) {
  const { data } = useData(() => (produit ? services.stock.mouvements(produit.id, 15) : Promise.resolve([])), [produit?.id]);
  return (
    <Feuille ouverte={!!produit} onFermer={onFermer} surtitre="Journal des mouvements" titre={produit?.nom ?? ''}>
      {!data && <Squelette className="h-32" />}
      {data && data.length === 0 && <p className="py-4 text-sm text-muted">Aucun mouvement enregistré.</p>}
      {data && produit && (
        <ul className="divide-y divide-line">
          {data.map((m) => (
            <li key={m.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{TYPES_MOUVEMENT[m.type]}{m.motif && m.motif !== TYPES_MOUVEMENT[m.type] ? <span className="font-normal text-muted"> · {m.motif}</span> : null}</p>
                <p className="text-sm text-muted">{new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à {heureDe(m.date)} · {nombre(m.avant)} → {nombre(m.apres)} {produit.unite}</p>
              </div>
              <p className={cn('tabular shrink-0 font-semibold', m.quantite < 0 && 'text-brique', m.type === 'perte' && m.quantite === 0 && 'text-muted')}>
                {m.type === 'perte' && m.quantite === 0 && m.perdu ? `perte ${nombre(m.perdu)}` : `${signe(m.quantite)} ${produit.unite}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Feuille>
  );
}
