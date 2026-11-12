import { useState, type ReactNode } from 'react';
import { Check, ChevronDown, Thermometer } from 'lucide-react';
import { services } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { ajouterJours, etatControle, heureDe, jourDe, jourLong, jourSaisissable } from '@/data/rules';
import type { Employe, PointControle, Releve } from '@/data/schemas';
import { Badge, cn, EnTetePage, Progression, Segmente, Squelette } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';

const MOMENTS: Array<{ cle: PointControle['moment']; label: string }> = [
  { cle: 'ouverture', label: 'Ouverture' },
  { cle: 'service', label: 'Pendant le service' },
  { cle: 'fermeture', label: 'Fermeture' },
];

export function HaccpPage() {
  const auj = jourDe(useMaintenant());
  const hier = ajouterJours(auj, -1);
  const [jour, setJour] = useState<string>(auj);
  const [par, setPar] = useState('');
  const { data } = useData(async () => {
    const [points, releves, employes] = await Promise.all([services.haccp.points(), services.haccp.releves(jour), services.equipe.employes()]);
    return { points, releves, employes };
  }, [jour]);

  const etats = data?.points.map((p) => etatControle(p, data.releves.find((r) => r.pointId === p.id))) ?? [];
  const faits = etats.filter((e) => e !== 'a-faire').length;
  const nc = etats.filter((e) => e === 'non-conforme').length;
  const total = data?.points.length ?? 0;

  return (
    <div className="space-y-6">
      <EnTetePage surtitre={jourLong(jour)} titre="HACCP" />

      <div className="grid gap-3 desk:grid-cols-[1fr_auto] desk:items-end">
        <div className="rounded-card bg-surface p-5 shadow-card ring-1 ring-inset ring-line">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-muted">Relevés du jour</p>
            {nc > 0 ? <Badge ton="alerte">{nc} hors seuil</Badge> : data && <EtatSection faits={faits} total={total} />}
          </div>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="display tabular text-[2.25rem] text-craie">{faits}</span>
            <span className="text-muted">sur {total} faits</span>
          </p>
          <Progression valeur={total ? faits / total : 0} ton={nc ? 'brique' : faits === total ? 'olive' : 'prune'} label="Avancement des relevés" className="mt-4" />
        </div>
        <Segmente label="Jour" valeur={jour} onChange={setJour} options={[{ valeur: auj, label: 'Aujourd\'hui' }, { valeur: hier, label: 'Hier' }]} />
      </div>

      {/* Qui coche aujourd'hui ? : un prénom à toucher, comme dans le logiciel */}
      <div id="qui" tabIndex={-1} className={cn('rounded-card bg-surface p-4 shadow-card ring-inset outline-none', par ? 'ring-1 ring-line' : 'ring-2 ring-orange/60')}>
        <p id="qui-titre" className="font-semibold text-craie">Qui coche aujourd'hui ?</p>
        {!par && <p className="mt-0.5 text-sm text-muted">Touche ton prénom avant de cocher : chaque relevé est signé.</p>}
        <div role="radiogroup" aria-labelledby="qui-titre" className="mt-3 flex flex-wrap gap-2">
          {data?.employes.map((e) => {
            const choisi = e.id === par;
            return (
              <button
                key={e.id}
                role="radio"
                aria-checked={choisi}
                onClick={() => setPar(choisi ? '' : e.id)}
                className={cn('h-11 rounded-field px-4 text-[0.9375rem] transition-colors', choisi ? 'bg-prune font-semibold text-white' : 'bg-surface font-medium text-craie shadow-card ring-1 ring-inset ring-line-strong hover:bg-creme')}
              >
                {e.prenom}
              </button>
            );
          })}
        </div>
      </div>

      {!data && <Squelette className="h-64" />}
      {data && (
        <div className="space-y-3">
          {MOMENTS.map((m) => {
            const pts = data.points.filter((p) => p.moment === m.cle);
            const fait = pts.filter((p) => etatControle(p, data.releves.find((r) => r.pointId === p.id)) !== 'a-faire').length;
            const horsSeuil = pts.some((p) => etatControle(p, data.releves.find((r) => r.pointId === p.id)) === 'non-conforme');
            return (
              <SectionRepliable key={`${jour}-${m.cle}`} id={`m-${m.cle}`} titre={m.label} sousTitre={`${pts.length} contrôle${pts.length > 1 ? 's' : ''}`} ouverte={fait < pts.length || horsSeuil} etat={horsSeuil ? <Badge ton="alerte">Hors seuil</Badge> : <EtatSection faits={fait} total={pts.length} />}>
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 desk:grid-cols-2">
                  {pts.map((p) => (
                    <li key={p.id}>
                      <Controle point={p} releve={data.releves.find((r) => r.pointId === p.id)} jour={jour} auj={auj} par={par} employes={data.employes} />
                    </li>
                  ))}
                </ul>
              </SectionRepliable>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Section en accordéon : titre, sous-titre, état à droite (repris du logiciel Evolux-AI). */
function SectionRepliable({ id, titre, sousTitre, etat, ouverte: ouverteInit, children }: { id: string; titre: string; sousTitre: string; etat: ReactNode; ouverte: boolean; children: ReactNode }) {
  const [ouverte, setOuverte] = useState(ouverteInit);
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-inset ring-line">
      <button onClick={() => setOuverte(!ouverte)} aria-expanded={ouverte} aria-controls={`${id}-contenu`} className={cn('flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-creme/60', ouverte && 'bg-creme/60')}>
        <span className="min-w-0 flex-1">
          <span id={id} className="block font-semibold text-craie">{titre}</span>
          <span className="block text-xs text-muted">{sousTitre}</span>
        </span>
        {etat}
        <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted transition-transform', ouverte && 'rotate-180')} />
      </button>
      {ouverte && <div id={`${id}-contenu`} className="border-t border-line p-3">{children}</div>}
    </section>
  );
}

function EtatSection({ faits, total }: { faits: number; total: number }) {
  if (!total) return <Badge ton="conforme">Rien de prévu</Badge>;
  return faits === total ? <Badge ton="conforme">Terminé</Badge> : <Badge ton="afaire">{faits}/{total} fait</Badge>;
}

function Controle({ point, releve, jour, auj, par, employes }: { point: PointControle; releve: Releve | undefined; jour: string; auj: string; par: string; employes: Employe[] }) {
  const { notifier } = useRetours();
  const etat = etatControle(point, releve);
  const [valeur, setValeur] = useState(releve?.valeur !== undefined ? String(releve.valeur).replace('.', ',') : '');
  const modifiable = jourSaisissable(jour, auj);
  const auteur = employes.find((e) => e.id === releve?.par)?.prenom;

  const exigerAuteur = () => {
    if (par) return true;
    notifier({ type: 'nouveau', titre: 'Qui coche ?', texte: 'Touche ton prénom en haut de la page avant de saisir.', conseil: 'Un relevé est toujours signé' });
    document.getElementById('qui')?.focus();
    return false;
  };

  const enregistrerTemp = async () => {
    const n = Number(valeur.replace(',', '.'));
    if (valeur === '' || !Number.isFinite(n) || !exigerAuteur()) return;
    await services.haccp.enregistrer({ pointId: point.id, jour, valeur: n, fait: true, par });
    const horsSeuil = (point.min !== undefined && n < point.min) || (point.max !== undefined && n > point.max);
    if (horsSeuil) notifier({ type: 'alerte', titre: `${point.libelle} à ${n} °C`, texte: 'Hors seuil : isole les produits concernés et préviens ton responsable.', conseil: 'Recontrôler dans 30 min' });
  };

  const basculer = async () => {
    if (!exigerAuteur()) return;
    await services.haccp.enregistrer({ pointId: point.id, jour, fait: !(releve?.fait ?? false), par });
  };

  const seuil = point.type === 'temperature' ? (point.min !== undefined ? `${point.min} à ${point.max} °C` : `≤ ${point.max} °C`) : null;

  return (
    <div className={cn('rounded-card bg-surface p-4 shadow-card ring-1 ring-inset', etat === 'non-conforme' ? 'ring-brique/50' : 'ring-line')}>
      <div className="flex items-start gap-3">
        {point.type === 'tache' ? (
          <button
            onClick={() => void basculer()}
            disabled={!modifiable}
            aria-pressed={etat === 'conforme'}
            aria-label={`${point.libelle} : ${etat === 'conforme' ? 'fait' : 'à faire'}`}
            className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-field ring-2 ring-inset transition-colors', etat === 'conforme' ? 'bg-olive text-white ring-olive' : 'text-transparent ring-line-strong hover:ring-prune')}
          >
            <Check className="size-6" strokeWidth={3} />
          </button>
        ) : (
          <span className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-field', etat === 'non-conforme' ? 'bg-brique-soft text-brique' : etat === 'conforme' ? 'bg-olive-soft text-olive' : 'bg-prune-soft text-prune')}>
            <Thermometer className="size-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={cn('font-semibold', etat === 'conforme' && point.type === 'tache' && 'text-muted line-through')}>{point.libelle}</p>
          <p className="text-sm text-muted">
            {point.zone}
            {seuil && ` · ${seuil}`}
            {releve?.fait && auteur && ` · ${auteur}, ${heureDe(releve.heure)}`}
          </p>
        </div>
        {etat === 'non-conforme' && <Badge ton="alerte">Hors seuil</Badge>}
        {etat === 'conforme' && point.type === 'temperature' && <Badge ton="conforme">Conforme</Badge>}
      </div>

      {point.type === 'temperature' && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void enregistrerTemp();
          }}
        >
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-field bg-surface px-3 ring-1 ring-inset ring-line-strong focus-within:ring-2 focus-within:ring-prune">
            <span className="sr-only">Température de {point.libelle}</span>
            <input
              inputMode="decimal"
              disabled={!modifiable}
              value={valeur}
              onChange={(e) => setValeur(e.target.value.replace(/[^0-9.,-]/g, ''))}
              placeholder="Température"
              className="tabular min-w-0 flex-1 bg-transparent font-semibold outline-none placeholder:font-normal placeholder:text-muted"
            />
            <span className="text-muted">°C</span>
          </label>
          <button type="submit" disabled={!modifiable || valeur === ''} className="h-12 shrink-0 rounded-field bg-surface px-4 font-semibold text-craie shadow-card ring-1 ring-inset ring-line-strong transition-colors hover:bg-creme disabled:opacity-40">
            {releve?.fait ? 'Corriger' : 'Valider'}
          </button>
        </form>
      )}
    </div>
  );
}
