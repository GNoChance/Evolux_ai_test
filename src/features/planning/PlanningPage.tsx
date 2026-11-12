import { useState } from 'react';
import { CalendarX2, LogIn, LogOut, UserRoundCheck } from 'lucide-react';
import { services } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { ajouterJours, dateDe, dureeMinutes, formatDuree, heureDe, jourDe, jourLong, lundiDe, statutPresence, type StatutPresence } from '@/data/rules';
import type { Creneau, Employe, Pointage } from '@/data/schemas';
import { Badge, Bouton, cn, EnTetePage, Pastille, Squelette, TitreSection, Vide, type TonBadge } from '@/design/ui';
import { Feuille } from '@/design/Feuille';
import { useRetours } from '@/pwa/Ticket';

const STATUTS: Record<StatutPresence, { label: string; ton: TonBadge }> = {
  'en-poste': { label: 'En poste', ton: 'conforme' },
  'en-retard': { label: 'En retard', ton: 'alerte' },
  'a-venir': { label: 'À venir', ton: 'neutre' },
  parti: { label: 'Parti', ton: 'marque' },
  absent: { label: 'Absent', ton: 'alerte' },
};

export function PlanningPage() {
  const maintenant = useMaintenant(30_000);
  const auj = jourDe(maintenant);
  const [jour, setJour] = useState(auj);
  const [pointerOuvert, setPointerOuvert] = useState(false);
  const { data } = useData(async () => {
    const [creneaux, pointages, employes] = await Promise.all([services.equipe.creneauxSemaine(jour), services.equipe.pointagesDuJour(auj), services.equipe.employes()]);
    return { creneaux, pointages, employes };
  }, [jour, auj]);

  const lundi = lundiDe(jour);
  const semaine = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
  const duJour = data?.creneaux.filter((c) => c.jour === jour) ?? [];
  const heuresJour = duJour.reduce((s, c) => s + dureeMinutes(c.debut, c.fin), 0);
  const numSemaine = numeroSemaine(jour);

  return (
    <div className="space-y-6">
      <EnTetePage
        surtitre={`Semaine ${numSemaine}`}
        titre="Planning & pointage"
        actions={
          <span className="hidden desk:block"><Bouton icone={<UserRoundCheck className="size-5" />} onClick={() => setPointerOuvert(true)}>
            Qui pointe ?
          </Bouton></span>
        }
      />

      {/* Bande de la semaine */}
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-7 gap-1.5 desk:gap-2">
          {semaine.map((j) => {
            const d = dateDe(j);
            const actif = j === jour;
            const estAuj = j === auj;
            const n = data?.creneaux.filter((c) => c.jour === j).length ?? 0;
            return (
              <button
                key={j}
                onClick={() => setJour(j)}
                aria-pressed={actif}
                aria-label={`${jourLong(j)}, ${n} créneaux`}
                className={cn('relative flex flex-col items-center rounded-field py-2.5 transition-colors desk:py-3', actif ? 'bg-prune-soft text-prune ring-1 ring-inset ring-prune/30' : 'bg-surface shadow-card ring-1 ring-inset ring-line hover:ring-line-strong')}
              >
                <span className={cn('text-xs capitalize', actif ? 'text-prune/80' : 'text-muted')}>{new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(d).replace('.', '')}</span>
                <span className="tabular text-lg font-semibold">{d.getDate()}</span>
                {estAuj && <span className="absolute bottom-1 size-1.5 rounded-full bg-prune" aria-hidden />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex gap-2">
        <Bouton variante="fantome" taille="s" onClick={() => setJour(ajouterJours(jour, -7))}>← Semaine précédente</Bouton>
        {lundi !== lundiDe(auj) ? <Bouton variante="secondaire" taille="s" onClick={() => setJour(auj)}>Cette semaine</Bouton> : <Badge ton="marque" className="self-center">Semaine actuelle</Badge>}
        <Bouton variante="fantome" taille="s" onClick={() => setJour(ajouterJours(jour, 7))} className="ml-auto">Semaine suivante →</Bouton>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 desk:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] desk:gap-6">
        <section aria-labelledby="jour" className="space-y-3">
          <TitreSection id="jour" apres={<span className="text-sm text-muted">{duJour.length} pers. · {formatDuree(heuresJour)}</span>}>
            <span className="capitalize">{jour === auj ? 'Aujourd\'hui' : jourLong(jour)}</span>
          </TitreSection>
          {!data && <Squelette className="h-56" />}
          {data && duJour.length === 0 && <Vide icone={<CalendarX2 className="size-8" />} titre="Personne de prévu" texte="Aucun créneau ce jour-là." />}
          <ul className="space-y-2">
            {data && duJour.map((c, i) => (
              <li key={c.id} className="animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                <LigneCreneau c={c} e={data.employes.find((e) => e.id === c.employeId)} pointage={jour === auj ? data.pointages.find((p) => p.employeId === c.employeId) : undefined} estAuj={jour === auj} maintenant={maintenant} />
              </li>
            ))}
          </ul>
          <Bouton plein taille="l" icone={<UserRoundCheck className="size-5" />} onClick={() => setPointerOuvert(true)} className="desk:hidden">
            Qui pointe ?
          </Bouton>
        </section>

        <section aria-labelledby="heures" className="space-y-3">
          <TitreSection id="heures">Heures de la semaine</TitreSection>
          <div className="rounded-card bg-surface p-5 shadow-card ring-1 ring-inset ring-line">
            {data?.employes.map((e) => {
              const min = data.creneaux.filter((c) => c.employeId === e.id).reduce((s, c) => s + dureeMinutes(c.debut, c.fin), 0);
              if (!min) return null;
              return (
                <div key={e.id} className="flex items-center gap-3 py-2">
                  <span className="w-20 shrink-0 font-medium">{e.prenom}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                    <div className={cn('h-full rounded-full', min > 35 * 60 ? 'bg-orange' : 'bg-prune')} style={{ width: `${Math.min(100, (min / (45 * 60)) * 100)}%` }} />
                  </div>
                  <span className={cn('tabular w-16 text-right text-sm', min > 35 * 60 ? 'font-semibold text-ambre' : 'text-muted')}>{formatDuree(min)}</span>
                </div>
              );
            })}
            <p className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm text-muted"><span aria-hidden className="size-2 rounded-full bg-orange" /> Au-delà de 35 h : heures supplémentaires</p>
          </div>
        </section>
      </div>

      {data && <Pointer ouvert={pointerOuvert} onFermer={() => setPointerOuvert(false)} creneaux={data.creneaux.filter((c) => c.jour === auj)} employes={data.employes} pointages={data.pointages} />}
    </div>
  );
}

function LigneCreneau({ c, e, pointage, estAuj, maintenant }: { c: Creneau; e: Employe | undefined; pointage: Pointage | undefined; estAuj: boolean; maintenant: Date }) {
  const statut = estAuj ? statutPresence(c, pointage, maintenant) : null;
  return (
    <div className={cn('flex items-center gap-3 rounded-card bg-surface p-3 pr-4 shadow-card ring-1 ring-inset', statut === 'en-retard' ? 'ring-brique/50' : 'ring-line')}>
      <Pastille ton={statut === 'en-retard' ? 'brique-soft' : 'prune-soft'}>{e?.prenom[0]}</Pastille>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{e?.prenom}</p>
        <p className="text-sm text-muted">
          {c.poste} · {c.debut} – {c.fin}
          {pointage && ` · arrivé ${heureDe(pointage.arrivee)}`}
          {pointage?.depart && ` · parti ${heureDe(pointage.depart)}`}
        </p>
      </div>
      {statut ? <Badge ton={STATUTS[statut].ton}>{STATUTS[statut].label}</Badge> : <span className="tabular text-sm text-muted">{formatDuree(dureeMinutes(c.debut, c.fin))}</span>}
    </div>
  );
}

function Pointer({ ouvert, onFermer, creneaux, employes, pointages }: { ouvert: boolean; onFermer: () => void; creneaux: Creneau[]; employes: Employe[]; pointages: Pointage[] }) {
  const { notifier } = useRetours();
  const prevus = new Set(creneaux.map((c) => c.employeId));
  const liste = [...employes].sort((a, b) => Number(prevus.has(b.id)) - Number(prevus.has(a.id)));

  const action = async (e: Employe, p: Pointage | undefined) => {
    if (!p) {
      await services.equipe.pointerArrivee(e.id);
      notifier({ type: 'valide', titre: `Bonjour ${e.prenom}`, texte: `Arrivée pointée à ${heureDe(new Date().toISOString())}.`, conseil: 'Bon service !' });
    } else {
      await services.equipe.pointerDepart(e.id);
      notifier({ type: 'valide', titre: `À bientôt ${e.prenom}`, texte: `Départ pointé à ${heureDe(new Date().toISOString())}.` });
    }
    onFermer();
  };

  return (
    <Feuille ouverte={ouvert} onFermer={onFermer} surtitre="Pointage" titre="Qui pointe ?">
      <ul className="space-y-2 pt-2">
        {liste.map((e) => {
          const p = pointages.find((x) => x.employeId === e.id);
          const fini = !!p?.depart;
          return (
            <li key={e.id}>
              <button
                disabled={fini}
                onClick={() => void action(e, p)}
                className="flex min-h-16 w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left shadow-card ring-1 ring-inset ring-line transition-colors hover:ring-line-strong disabled:opacity-50"
              >
                <Pastille ton="prune-soft">{e.prenom[0]}</Pastille>
                <span className="flex-1">
                  <span className="block font-semibold">{e.prenom}</span>
                  <span className="block text-sm text-muted">{prevus.has(e.id) ? e.poste : `${e.poste} · non prévu aujourd'hui`}</span>
                </span>
                {fini ? (
                  <span className="text-sm text-muted">Parti à {heureDe(p!.depart!)}</span>
                ) : p ? (
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-field bg-surface px-3 text-sm font-semibold text-craie ring-1 ring-inset ring-line-strong"><LogOut className="size-4" /> Départ</span>
                ) : (
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-field bg-prune px-3 text-sm font-semibold text-white"><LogIn className="size-4" /> Arrivée</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-center text-sm text-muted">Une erreur ? Demande à ton responsable.</p>
    </Feuille>
  );
}

function numeroSemaine(jour: string): number {
  const d = dateDe(jour);
  const cible = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const j = cible.getUTCDay() || 7;
  cible.setUTCDate(cible.getUTCDate() + 4 - j);
  const debut = new Date(Date.UTC(cible.getUTCFullYear(), 0, 1));
  return Math.ceil(((cible.getTime() - debut.getTime()) / 86_400_000 + 1) / 7);
}
