import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Euro, Moon, Sun, Users } from 'lucide-react';
import { services } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { bornesPeriode, dateDe, decalerPeriode, euros, evolution, jourDe, jourLong, nombre, pourcent, prix, synthese, type Periode, type Synthese } from '@/data/rules';
import type { VenteJour } from '@/data/schemas';
import { Badge, Bouton, cn, EnTetePage, Progression, Segmente, Squelette, TitreSection } from '@/design/ui';
import { Feuille } from '@/design/Feuille';
import { useRetours } from '@/pwa/Ticket';

const LIBELLE_PREC: Record<Periode, string> = { jour: 'même jour sem. dernière', semaine: 'semaine dernière', mois: 'mois dernier' };

function titrePeriode(p: Periode, debut: string, fin: string, auj: string): string {
  const d = dateDe(debut);
  if (p === 'jour') return debut === auj ? `Aujourd'hui · ${jourLong(debut)}` : jourLong(debut);
  if (p === 'mois') return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d);
  const f = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
  return `Du ${f.format(d)} au ${f.format(dateDe(fin))}`;
}

export function ChiffresPage() {
  const auj = jourDe(useMaintenant());
  const [periode, setPeriode] = useState<Periode>('semaine');
  const [reference, setReference] = useState(auj);
  const [saisie, setSaisie] = useState<string | null>(null);

  const b = bornesPeriode(periode, reference, auj);
  // Le graphique montre toujours la semaine (pour un jour) ou la période entière.
  const graphe = periode === 'jour' ? bornesPeriode('semaine', reference, auj) : b;

  const { data } = useData(async () => {
    const [jours, prec] = await Promise.all([services.ventes.periode(graphe.debut, graphe.fin), services.ventes.periode(b.precedente.debut, b.precedente.fin)]);
    return { jours, prec };
  }, [graphe.debut, graphe.fin, b.precedente.debut, b.precedente.fin]);

  const dansPeriode = data?.jours.filter((v) => v.jour >= b.debut && v.jour <= b.aDate) ?? [];
  const s = synthese(dansPeriode);
  const p = synthese(data?.prec ?? []);
  const enCours = b.fin >= auj && b.debut <= auj;
  const futur = b.debut > auj;

  return (
    <div className="space-y-6">
      <EnTetePage
        surtitre={titrePeriode(periode, b.debut, b.fin, auj)}
        titre="Chiffres"
        actions={<Bouton icone={<Euro className="size-4" />} onClick={() => setSaisie(periode === 'jour' && reference <= auj ? reference : auj)}>Saisir le CA</Bouton>}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Segmente<Periode>
          label="Période"
          valeur={periode}
          onChange={(v) => { setPeriode(v); setReference(auj); }}
          options={[{ valeur: 'jour', label: 'Jour' }, { valeur: 'semaine', label: 'Semaine' }, { valeur: 'mois', label: 'Mois' }]}
        />
        <div className="ml-auto flex items-center gap-2">
          <Bouton variante="secondaire" taille="s" carre aria-label="Période précédente" onClick={() => setReference(decalerPeriode(periode, reference, -1))}>
            <ChevronLeft className="size-4" />
          </Bouton>
          {!enCours && <Bouton variante="secondaire" taille="s" onClick={() => setReference(auj)}>Aujourd'hui</Bouton>}
          <Bouton variante="secondaire" taille="s" carre aria-label="Période suivante" disabled={b.fin >= auj} onClick={() => setReference(decalerPeriode(periode, reference, 1))}>
            <ChevronRight className="size-4" />
          </Bouton>
        </div>
      </div>

      {!data ? (
        <div className="grid gap-3 desk:grid-cols-3">{[0, 1, 2].map((i) => <Squelette key={i} className="h-40" />)}</div>
      ) : (
        <>
          <section aria-label="Synthèse" className="grid grid-cols-[minmax(0,1fr)] gap-3 desk:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <CarteCA s={s} p={p} periode={periode} enCours={enCours} futur={futur} />
            <CarteCouverts s={s} p={p} periode={periode} />
            <CarteTicket s={s} p={p} periode={periode} />
          </section>

          <section aria-labelledby="graphe" className="rounded-card bg-surface p-5 shadow-card ring-1 ring-inset ring-line">
            <TitreSection id="graphe" apres={<LegendeObjectif />}>
              CA par jour{periode === 'jour' ? ' de la semaine' : ''}
            </TitreSection>
            <Histogramme jours={data.jours} auj={auj} selection={periode === 'jour' ? reference : null} periode={periode === 'mois' ? 'mois' : 'semaine'} onChoisir={(j) => { setPeriode('jour'); setReference(j); }} />
            <TableauDetail jours={data.jours.filter((v) => v.jour <= auj)} />
          </section>
        </>
      )}

      <SaisirCA jour={saisie} auj={auj} onFermer={() => setSaisie(null)} />
    </div>
  );
}

// ─── Cartes de synthèse ───
function Evolution({ actuel, precedent, periode }: { actuel: number; precedent: number; periode: Periode }) {
  const e = evolution(actuel, precedent);
  if (e === null) return null;
  return <Badge ton={e >= 0.02 ? 'conforme' : e <= -0.05 ? 'alerte' : 'neutre'}>{pourcent(e)} vs {LIBELLE_PREC[periode]}</Badge>;
}

function Carte({ titre, icone, children, delai }: { titre: string; icone: ReactNode; children: ReactNode; delai: number }) {
  return (
    <div className="animate-rise rounded-card bg-surface p-5 shadow-card ring-1 ring-inset ring-line" style={{ animationDelay: `${delai}ms` }}>
      <p className="flex items-center gap-2 text-sm font-semibold text-muted">
        <span className="inline-flex size-7 items-center justify-center rounded-field bg-prune-soft text-prune">{icone}</span>
        {titre}
      </p>
      {children}
    </div>
  );
}

function CarteCA({ s, p, periode, enCours, futur }: { s: Synthese; p: Synthese; periode: Periode; enCours: boolean; futur: boolean }) {
  const part = s.objectif ? s.ca / s.objectif : 0;
  return (
    <Carte titre="Chiffre d'affaires" icone={<Euro className="size-4" />} delai={0}>
      <p className="display tabular mt-3 text-[2.5rem] text-craie">{futur ? '–' : euros(s.ca)}</p>
      <p className="mt-1 text-sm text-muted">
        Objectif {euros(s.objectif)}{enCours && periode !== 'jour' ? ' à date' : ''} · {Math.round(part * 100)} %
      </p>
      <Progression valeur={part} ton={part >= 1 ? 'olive' : 'prune'} label="Progression vers l'objectif" className="mt-3" />
      <div className="mt-3 flex flex-wrap gap-2">
        <Evolution actuel={s.ca} precedent={p.ca} periode={periode} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
        <div>
          <dt className="flex items-center gap-1.5 text-muted"><Sun className="size-3.5" aria-hidden /> Midi</dt>
          <dd className="tabular mt-0.5 font-semibold">{euros(s.midi)}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-muted"><Moon className="size-3.5" aria-hidden /> Soir</dt>
          <dd className="tabular mt-0.5 font-semibold">{euros(s.soir)}</dd>
        </div>
      </dl>
    </Carte>
  );
}

function CarteCouverts({ s, p, periode }: { s: Synthese; p: Synthese; periode: Periode }) {
  return (
    <Carte titre="Couverts" icone={<Users className="size-4" />} delai={60}>
      <p className="display tabular mt-3 text-[2.5rem] text-craie">{nombre(s.couverts)}</p>
      <p className="mt-1 text-sm text-muted">Midi {nombre(s.couvertsMidi)} · Soir {nombre(s.couvertsSoir)}</p>
      <div className="mt-3 flex flex-wrap gap-2"><Evolution actuel={s.couverts} precedent={p.couverts} periode={periode} /></div>
    </Carte>
  );
}

function CarteTicket({ s, p, periode }: { s: Synthese; p: Synthese; periode: Periode }) {
  return (
    <Carte titre="Ticket moyen" icone={<Euro className="size-4" />} delai={120}>
      <p className="display tabular mt-3 text-[2.5rem] text-craie">{s.ticketMoyen === null ? '–' : prix(s.ticketMoyen)}</p>
      <p className="mt-1 text-sm text-muted">CA divisé par le nombre de couverts</p>
      {s.ticketMoyen !== null && p.ticketMoyen !== null && (
        <div className="mt-3 flex flex-wrap gap-2"><Evolution actuel={s.ticketMoyen} precedent={p.ticketMoyen} periode={periode} /></div>
      )}
    </Carte>
  );
}

// ─── Histogramme : une barre par jour, repère d'objectif, info-bulle au survol ───
function LegendeObjectif() {
  return (
    <span className="flex items-center gap-3 text-xs text-muted">
      <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-prune" /> CA</span>
      <span className="flex items-center gap-1.5"><span aria-hidden className="w-3 border-t-2 border-dashed border-craie/50" /> Objectif</span>
    </span>
  );
}

function Histogramme({ jours, auj, selection, periode, onChoisir }: { jours: VenteJour[]; auj: string; selection: string | null; periode: Periode; onChoisir: (jour: string) => void }) {
  const [survol, setSurvol] = useState<number | null>(null);
  const max = Math.max(1, ...jours.map((v) => Math.max(v.montant, v.objectif)));
  const H = 180;
  const mois = periode === 'mois';
  const actif = survol !== null ? jours[survol] : undefined;

  return (
    <div className="relative mt-5">
      {/* Grille discrète : 0 et le maximum */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 border-t border-line" style={{ height: H }} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ top: H }} />
      <p aria-hidden className="tabular pointer-events-none absolute -top-4 right-0 text-[0.6875rem] text-muted">{euros(max)}</p>

      <div className="flex items-end gap-0.5" style={{ height: H }} onMouseLeave={() => setSurvol(null)}>
        {jours.map((v, i) => {
          const avenir = v.jour > auj;
          const choisi = v.jour === selection;
          return (
            <button
              key={v.jour}
              type="button"
              disabled={avenir}
              onMouseEnter={() => setSurvol(i)}
              onFocus={() => setSurvol(i)}
              onBlur={() => setSurvol(null)}
              onClick={() => onChoisir(v.jour)}
              aria-label={`${jourLong(v.jour)} : ${euros(v.montant)}, objectif ${euros(v.objectif)}`}
              className="group relative flex h-full min-w-0 flex-1 flex-col justify-end outline-none"
            >
              {/* Repère d'objectif */}
              <span aria-hidden className="absolute inset-x-0 border-t-2 border-dashed border-craie/35" style={{ bottom: (v.objectif / max) * H }} />
              <span
                aria-hidden
                className={cn(
                  'barre-monte relative mx-auto w-full max-w-10 rounded-t-[4px] transition-[filter,opacity]',
                  avenir ? 'bg-line' : 'bg-prune',
                  choisi && 'ring-2 ring-prune ring-offset-2 ring-offset-surface',
                  survol !== null && survol !== i && 'opacity-45',
                  'group-focus-visible:ring-2 group-focus-visible:ring-prune group-focus-visible:ring-offset-2',
                )}
                style={{ height: Math.max(avenir ? 2 : 4, (v.montant / max) * H), animationDelay: `${i * (mois ? 12 : 40)}ms` }}
              />
            </button>
          );
        })}
      </div>

      <div aria-hidden className="mt-2 flex gap-0.5">
        {jours.map((v) => {
          const d = dateDe(v.jour);
          const montrer = !mois || d.getDate() === 1 || d.getDate() % 5 === 0;
          return (
            <span key={v.jour} className={cn('min-w-0 flex-1 text-center text-[0.6875rem] tabular', v.jour === auj ? 'font-semibold text-prune' : 'text-muted')}>
              {montrer ? (mois ? d.getDate() : new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(d).replace('.', '')) : ''}
            </span>
          );
        })}
      </div>

      {actif && survol !== null && (
        <div
          role="status"
          className="pointer-events-none absolute -top-2 z-10 w-48 -translate-x-1/2 -translate-y-full rounded-card bg-surface p-3 text-sm shadow-panel ring-1 ring-inset ring-line"
          style={{ left: `clamp(96px, ${((survol + 0.5) / jours.length) * 100}%, calc(100% - 96px))` }}
        >
          <p className="font-semibold text-craie first-letter:uppercase">{jourLong(actif.jour)}</p>
          <p className="tabular mt-1 flex justify-between"><span className="text-muted">CA</span> <span className="font-semibold">{euros(actif.montant)}</span></p>
          <p className="tabular flex justify-between"><span className="text-muted">Objectif</span> <span>{euros(actif.objectif)}</span></p>
          {actif.midi !== undefined && (
            <>
              <p className="tabular flex justify-between"><span className="text-muted">Midi</span> <span>{euros(actif.midi)}</span></p>
              <p className="tabular flex justify-between"><span className="text-muted">Soir</span> <span>{euros(actif.soir ?? 0)}</span></p>
            </>
          )}
          {actif.couvertsMidi !== undefined && <p className="tabular flex justify-between"><span className="text-muted">Couverts</span> <span>{(actif.couvertsMidi ?? 0) + (actif.couvertsSoir ?? 0)}</span></p>}
        </div>
      )}
    </div>
  );
}

function TableauDetail({ jours }: { jours: VenteJour[] }) {
  return (
    <details className="group mt-5 border-t border-line pt-4">
      <summary className="cursor-pointer list-none text-sm font-semibold text-prune hover:underline">
        <span className="group-open:hidden">Voir le détail jour par jour</span>
        <span className="hidden group-open:inline">Masquer le détail</span>
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-2 pr-3 font-semibold">Jour</th>
              <th className="py-2 pr-3 text-right font-semibold">Midi</th>
              <th className="py-2 pr-3 text-right font-semibold">Soir</th>
              <th className="py-2 pr-3 text-right font-semibold">CA</th>
              <th className="py-2 pr-3 text-right font-semibold">Objectif</th>
              <th className="py-2 text-right font-semibold">Couverts</th>
            </tr>
          </thead>
          <tbody className="tabular divide-y divide-line">
            {[...jours].reverse().map((v) => (
              <tr key={v.jour}>
                <td className="py-2 pr-3 first-letter:uppercase">{jourLong(v.jour)}</td>
                <td className="py-2 pr-3 text-right">{v.midi === undefined ? '–' : euros(v.midi)}</td>
                <td className="py-2 pr-3 text-right">{v.soir === undefined ? '–' : euros(v.soir)}</td>
                <td className={cn('py-2 pr-3 text-right font-semibold', v.montant < v.objectif && 'text-muted')}>{euros(v.montant)}</td>
                <td className="py-2 pr-3 text-right text-muted">{euros(v.objectif)}</td>
                <td className="py-2 text-right">{v.couvertsMidi === undefined ? '–' : (v.couvertsMidi ?? 0) + (v.couvertsSoir ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ─── Saisie du CA ───
function SaisirCA({ jour: jourInitial, auj, onFermer }: { jour: string | null; auj: string; onFermer: () => void }) {
  const { notifier } = useRetours();
  const [jour, setJour] = useState(auj);
  const [champs, setChamps] = useState({ midi: '', soir: '', couvertsMidi: '', couvertsSoir: '' });
  const [cle, setCle] = useState<string | null>(null);
  const [erreur, setErreur] = useState('');
  const [depuisService, setDepuisService] = useState(0);

  const charger = async (j: string) => {
    const [v] = await services.ventes.periode(j, j);
    setDepuisService(v?.depuisService ?? 0);
    const f = (n: number | undefined) => (n ? String(n).replace('.', ',') : '');
    setChamps({ midi: f(v?.midi), soir: f(v?.soir), couvertsMidi: f(v?.couvertsMidi), couvertsSoir: f(v?.couvertsSoir) });
  };
  if (jourInitial && cle !== jourInitial) {
    setCle(jourInitial);
    setJour(jourInitial);
    setErreur('');
    void charger(jourInitial);
  }
  if (!jourInitial && cle !== null) setCle(null);

  const n = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(/\s/g, '').replace(',', '.')));
  const total = n(champs.midi) + n(champs.soir);

  const enregistrer = async () => {
    const s = { jour, midi: n(champs.midi), soir: n(champs.soir), couvertsMidi: n(champs.couvertsMidi), couvertsSoir: n(champs.couvertsSoir) };
    try {
      await services.ventes.enregistrer(s);
      notifier({ type: 'valide', titre: 'CA enregistré', texte: `${jourLong(jour)} : ${euros(s.midi + s.soir)}` });
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Non enregistré. Réessaie.');
    }
  };

  const champ = (cleChamp: keyof typeof champs, label: string, suffixe: string, mode: 'decimal' | 'numeric') => (
    <label className="block">
      <span className="block text-[0.8125rem] font-semibold text-muted">{label}</span>
      <span className="mt-1.5 flex h-12 items-center gap-2 rounded-field bg-surface px-3 ring-1 ring-inset ring-line-strong focus-within:ring-2 focus-within:ring-prune">
        <input
          inputMode={mode}
          value={champs[cleChamp]}
          placeholder="0"
          onChange={(e) => { setChamps({ ...champs, [cleChamp]: e.target.value.replace(/[^0-9.,\s]/g, '') }); setErreur(''); }}
          className="tabular min-w-0 flex-1 bg-transparent text-right font-semibold outline-none placeholder:font-normal placeholder:text-muted"
        />
        <span className="text-sm text-muted">{suffixe}</span>
      </span>
    </label>
  );

  return (
    <Feuille
      ouverte={!!jourInitial}
      onFermer={onFermer}
      surtitre="Chiffres"
      titre="Saisir le CA"
      pied={<Bouton plein taille="l" onClick={() => void enregistrer()}>Enregistrer · {euros(total)}</Bouton>}
    >
      <form onSubmit={(e) => { e.preventDefault(); void enregistrer(); }} className="space-y-4 pt-2">
        <label className="block">
          <span className="block text-[0.8125rem] font-semibold text-muted">Jour</span>
          <input
            type="date"
            max={auj}
            value={jour}
            onChange={(e) => { if (e.target.value) { setJour(e.target.value); setErreur(''); void charger(e.target.value); } }}
            className="mt-1.5 h-12 w-full rounded-field bg-surface px-3 ring-1 ring-inset ring-line-strong outline-none focus:ring-2 focus:ring-prune"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {champ('midi', 'CA midi', '€', 'decimal')}
          {champ('soir', 'CA soir', '€', 'decimal')}
          {champ('couvertsMidi', 'Couverts midi', 'couv.', 'numeric')}
          {champ('couvertsSoir', 'Couverts soir', 'couv.', 'numeric')}
        </div>
        {depuisService > 0 && (
          <p className="rounded-field bg-olive-soft px-3 py-2 text-sm text-olive">
            Déjà inclus : {euros(depuisService)} venant des tables libérées en Service. Corrige seulement l'écart avec la caisse.
          </p>
        )}
        <p className="text-sm text-muted">Montants TTC lus sur la caisse. Une nouvelle saisie remplace la précédente pour ce jour.</p>
        {erreur && <p role="alert" className="text-sm font-medium text-brique">{erreur}</p>}
      </form>
    </Feuille>
  );
}
