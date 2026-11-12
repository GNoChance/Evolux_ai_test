import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Check, Truck, X } from 'lucide-react';
import { services } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { heureDe, jourDe, jourLong, nombre } from '@/data/rules';
import type { Employe, LigneLivraison, Livraison } from '@/data/schemas';
import { Badge, Bouton, cn, EnTetePage, Ligne, Pastille, Squelette, TitreSection, Vide } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';

export function ReceptionPage() {
  const { id } = useParams();
  const auj = jourDe(useMaintenant());
  const { data } = useData(async () => {
    const [jour, futur, employes] = await Promise.all([services.reception.duJour(auj), services.reception.aVenir(auj), services.equipe.employes()]);
    return { jour, futur, employes };
  }, [auj]);
  const selection = data && id ? [...data.jour, ...data.futur].find((l) => l.id === id) : undefined;

  return (
    <div className="desk:grid desk:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] desk:gap-8">
      <div className={cn('space-y-6', id && 'hidden desk:block')}>
        <EnTetePage surtitre={jourLong(auj)} titre="Réception" />
        {!data && <Squelette className="h-40" />}
        {data && (
          <>
            <section className="space-y-3" aria-labelledby="auj">
              <TitreSection id="auj">Aujourd'hui</TitreSection>
              {data.jour.length === 0 && <Vide icone={<Truck className="size-8" />} titre="Aucune livraison" texte="Rien n'est attendu aujourd'hui." />}
              <ul className="space-y-2">
                {data.jour.map((l) => (
                  <li key={l.id}><CarteLivraison l={l} active={l.id === id} /></li>
                ))}
              </ul>
            </section>
            {data.futur.length > 0 && (
              <section className="space-y-3" aria-labelledby="futur">
                <TitreSection id="futur">À venir</TitreSection>
                <ul className="space-y-2">
                  {data.futur.map((l) => (
                    <li key={l.id}><CarteLivraison l={l} active={l.id === id} futur /></li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      <div className={cn(!id && 'hidden desk:block')}>
        {id && data && !selection && <Vide icone={<Truck className="size-8" />} titre="Livraison introuvable" texte="Elle a peut-être été supprimée." />}
        {selection && data && <Controle key={selection.id} l={selection} employes={data.employes} auj={auj} />}
        {!id && (
          <div className="sticky top-10 hidden h-[calc(100dvh-5rem)] flex-col items-center justify-center rounded-card bg-surface text-center ring-1 ring-inset ring-line desk:flex">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-craie/5 text-muted"><Truck className="size-6" /></span>
            <p className="mt-3 font-semibold text-craie">Choisis une livraison</p>
            <p className="mt-1 text-sm text-muted">pour la contrôler ligne par ligne.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function CarteLivraison({ l, active, futur }: { l: Livraison; active: boolean; futur?: boolean }) {
  const faite = l.statut === 'controlee';
  return (
    <Ligne
      to={`/reception/${l.id}`}
      className={cn(active && 'ring-2 ring-prune')}
      avant={<Pastille ton={faite ? 'olive-soft' : 'prune-soft'}>{faite ? <Check className="size-5" /> : <Truck className="size-5" />}</Pastille>}
      titre={l.fournisseur}
      detail={`${futur ? jourLong(l.jour) + ' · ' : ''}${l.heurePrevue} · ${l.lignes.length} lignes`}
      apres={faite ? <Badge ton="conforme">Contrôlée</Badge> : futur ? <Badge>Prévue</Badge> : <Badge ton="afaire">À contrôler</Badge>}
    />
  );
}

function Controle({ l, employes, auj }: { l: Livraison; employes: Employe[]; auj: string }) {
  const navigate = useNavigate();
  const { notifier } = useRetours();
  const [lignes, setLignes] = useState<LigneLivraison[]>(() => l.lignes.map((x) => ({ ...x, recu: x.recu ?? x.attendu, conforme: x.conforme ?? true })));
  const [recuPar, setRecuPar] = useState(l.recuPar ?? '');
  const [envoi, setEnvoi] = useState(false);
  const faite = l.statut === 'controlee';
  const futur = l.jour > auj;
  const lectureSeule = faite || futur;
  const ecarts = lignes.filter((x) => !x.conforme || x.recu !== x.attendu).length;

  const maj = (i: number, p: Partial<LigneLivraison>) => setLignes((ls) => ls.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const valider = async () => {
    if (!recuPar) return;
    setEnvoi(true);
    try {
      await services.reception.valider(l.id, lignes, recuPar);
      notifier({ type: 'valide', titre: 'Réception validée', texte: `${l.fournisseur} : le stock est à jour.`, conseil: ecarts ? `${ecarts} écart${ecarts > 1 ? 's' : ''} noté${ecarts > 1 ? 's' : ''}` : 'Tout est conforme' });
      navigate('/reception');
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Réception non enregistrée', texte: e instanceof Error ? e.message : 'Réessaie.' });
      setEnvoi(false);
    }
  };

  return (
    <section aria-labelledby="ctrl" className="animate-rise space-y-5">
      <Link to="/reception" className="-ml-2 inline-flex h-11 items-center gap-2 rounded-field px-2 font-semibold text-prune desk:hidden">
        <ArrowLeft className="size-5" /> Livraisons
      </Link>
      <div className="rounded-card bg-surface p-5 shadow-card ring-1 ring-inset ring-line desk:p-6">
        <p className="text-sm text-muted">{futur ? jourLong(l.jour) : 'Aujourd\'hui'} · prévue {l.heurePrevue}</p>
        <h1 id="ctrl" className="display mt-1 text-[1.75rem]">{l.fournisseur}</h1>
        <p className="mt-2 text-muted">
          {faite
            ? `Contrôlée à ${heureDe(l.controleeA!)} par ${employes.find((e) => e.id === l.recuPar)?.prenom ?? '—'}`
            : futur
              ? 'Le contrôle s\'ouvrira le jour de la livraison.'
              : 'Pèse et compte avant de ranger. Refuse ce qui n\'est pas conforme.'}
        </p>
      </div>

      <ul className="space-y-2">
        {lignes.map((x, i) => (
          <li key={x.produitId} className={cn('rounded-card bg-surface p-4 shadow-card ring-1 ring-inset', x.conforme ? 'ring-line' : 'ring-brique/50')}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{x.nom}</p>
                <p className="text-sm text-muted">Commandé : {nombre(x.attendu)} {x.unite}</p>
              </div>
              {!x.conforme && <Badge ton="alerte">Refusé</Badge>}
              {x.conforme && x.recu !== x.attendu && <Badge ton="afaire">Écart</Badge>}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="flex h-12 items-center gap-2 rounded-field bg-surface px-3 ring-1 ring-inset ring-line-strong focus-within:ring-2 focus-within:ring-prune">
                <span className="text-sm text-muted">Reçu</span>
                <input
                  inputMode="decimal"
                  disabled={lectureSeule}
                  value={String(x.recu ?? '').replace('.', ',')}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(',', '.'));
                    maj(i, { recu: Number.isFinite(n) ? n : 0 });
                  }}
                  aria-label={`Quantité reçue de ${x.nom}`}
                  className="tabular w-16 bg-transparent text-right font-semibold outline-none"
                />
                <span className="text-sm text-muted">{x.unite}</span>
              </label>
              <div role="group" aria-label={`Conformité de ${x.nom}`} className="ml-auto inline-flex gap-0.5 rounded-field bg-craie/5 p-0.5">
                <button disabled={lectureSeule} onClick={() => maj(i, { conforme: true })} aria-pressed={x.conforme} className={cn('inline-flex h-10 items-center gap-1 rounded-[6px] px-3 text-sm', x.conforme ? 'bg-surface font-semibold text-olive shadow-card' : 'font-medium text-muted')}>
                  <Check className="size-4" /> Conforme
                </button>
                <button disabled={lectureSeule} onClick={() => maj(i, { conforme: false })} aria-pressed={!x.conforme} className={cn('inline-flex h-10 items-center gap-1 rounded-[6px] px-3 text-sm', !x.conforme ? 'bg-surface font-semibold text-brique shadow-card' : 'font-medium text-muted')}>
                  <X className="size-4" /> Refuser
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {!lectureSeule && (
        <div className="space-y-3 rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line">
          <label htmlFor="recu-par" className="block text-[0.8125rem] font-semibold text-muted">Reçu par</label>
          <select id="recu-par" value={recuPar} onChange={(e) => setRecuPar(e.target.value)} className="h-12 w-full rounded-field bg-surface px-3 ring-1 ring-inset ring-line-strong outline-none focus:ring-2 focus:ring-prune">
            <option value="">Choisir dans l'équipe…</option>
            {employes.map((e) => (
              <option key={e.id} value={e.id}>{e.prenom} · {e.poste}</option>
            ))}
          </select>
          <Bouton plein taille="l" onClick={valider} disabled={!recuPar || envoi}>
            {envoi ? 'Enregistrement…' : ecarts ? `Valider avec ${ecarts} écart${ecarts > 1 ? 's' : ''}` : 'Valider la réception'}
          </Bouton>
          {!recuPar && <p className="text-center text-sm text-muted">Indique qui réceptionne pour valider.</p>}
        </div>
      )}
    </section>
  );
}
