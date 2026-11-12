import { Link } from 'react-router';
import { CalendarDays, Check, ChevronRight, ClipboardCheck, Package, Truck, type LucideIcon } from 'lucide-react';
import { services } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { ajouterJours, dateDe, etatControle, euros, jourDe, jourLong, moment, niveauStock, salutation, statutPresence } from '@/data/rules';
import { Badge, cn, Pastille, Progression, Squelette, TitreSection } from '@/design/ui';

function useTableauDeBord(auj: string) {
  return useData(async () => {
    const [ventes, produits, livraisons, points, releves, creneaux, pointages, employes] = await Promise.all([
      services.ventes.derniersJours(8, auj),
      services.stock.lister(),
      services.reception.duJour(auj),
      services.haccp.points(),
      services.haccp.releves(auj),
      services.equipe.creneauxSemaine(auj),
      services.equipe.pointagesDuJour(auj),
      services.equipe.employes(),
    ]);
    return { ventes, produits, livraisons, points, releves, creneaux: creneaux.filter((c) => c.jour === auj), pointages, employes };
  }, [auj]);
}

export function AccueilPage() {
  const maintenant = useMaintenant();
  const auj = jourDe(maintenant);
  const { data } = useTableauDeBord(auj);

  const ventesJour = data?.ventes.at(-1);
  const memeJourSemaineDerniere = data?.ventes.find((v) => v.jour === ajouterJours(auj, -7));
  // La journée est en cours : on compare à l'objectif, pas à une journée complète.
  const partObjectif = ventesJour?.objectif ? ventesJour.montant / ventesJour.objectif : null;
  const nomJourDernier = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(dateDe(ajouterJours(auj, -7)));

  const alertesStock = data?.produits.filter((p) => niveauStock(p) !== 'ok') ?? [];
  const livraisonsAttendues = data?.livraisons.filter((l) => l.statut === 'attendue') ?? [];
  const livraisonsFaites = data?.livraisons.filter((l) => l.statut === 'controlee') ?? [];
  const relevesRestants = data ? data.points.filter((p) => etatControle(p, data.releves.find((r) => r.pointId === p.id)) === 'a-faire') : [];
  const nonConformes = data ? data.points.filter((p) => etatControle(p, data.releves.find((r) => r.pointId === p.id)) === 'non-conforme') : [];
  const presences = data
    ? data.creneaux.map((c) => ({ c, e: data.employes.find((e) => e.id === c.employeId), s: statutPresence(c, data.pointages.find((p) => p.employeId === c.employeId), maintenant) }))
    : [];
  const enPoste = presences.filter((p) => p.s === 'en-poste');
  const retards = presences.filter((p) => p.s === 'en-retard');

  type Tache = { texte: string; to: string; fait?: boolean; urgent?: boolean };
  const taches: Tache[] = [
    ...retards.map((r) => ({ texte: `${r.e?.prenom ?? '—'} n'a pas pointé (${r.c.debut})`, to: '/planning', urgent: true })),
    ...nonConformes.map((p) => ({ texte: `${p.libelle} hors seuil : action corrective`, to: '/haccp', urgent: true })),
    ...(alertesStock.length ? [{ texte: `Commander : ${alertesStock.slice(0, 2).map((p) => p.nom.split(' ')[0]).join(', ')}${alertesStock.length > 2 ? '…' : ''}`, to: '/stock', urgent: true }] : []),
    ...livraisonsAttendues.map((l) => ({ texte: `Contrôler la livraison ${l.fournisseur} (${l.heurePrevue})`, to: `/reception/${l.id}` })),
    ...(relevesRestants.length ? [{ texte: `${relevesRestants.length} relevé${relevesRestants.length > 1 ? 's' : ''} HACCP à faire`, to: '/haccp' }] : []),
    ...livraisonsFaites.map((l) => ({ texte: `Livraison ${l.fournisseur} contrôlée`, to: `/reception/${l.id}`, fait: true })),
  ];
  const restantes = taches.filter((t) => !t.fait).length;

  const tuiles: Array<{ to: string; icone: LucideIcon; titre: string; valeur: number; libelle: string; urgent: boolean }> = [
    { to: '/stock', icone: Package, titre: 'Stock', valeur: alertesStock.length, libelle: alertesStock.length > 1 ? 'produits à commander' : 'produit à commander', urgent: alertesStock.length > 0 },
    { to: '/reception', icone: Truck, titre: 'Réception', valeur: livraisonsAttendues.length, libelle: livraisonsAttendues.length > 1 ? 'livraisons attendues' : 'livraison attendue', urgent: false },
    { to: '/planning', icone: CalendarDays, titre: 'Planning', valeur: enPoste.length, libelle: 'en poste', urgent: retards.length > 0 },
    { to: '/haccp', icone: ClipboardCheck, titre: 'HACCP', valeur: relevesRestants.length, libelle: relevesRestants.length > 1 ? 'relevés à faire' : 'relevé à faire', urgent: nonConformes.length > 0 },
  ];

  const maxVente = Math.max(1, ...(data?.ventes.slice(-7).map((v) => Math.max(v.montant, v.objectif)) ?? [1]));

  return (
    <div className="space-y-6 desk:space-y-8">
      {/* ─── En-tête ─── */}
      <header className="animate-rise">
        <p className="text-sm text-muted">{moment(maintenant)} · {jourLong(auj)}</p>
        <h1 id="salut" className="display mt-1 text-hero">{salutation(maintenant)}, l'équipe.</h1>
        <p className="mt-1.5 text-muted">
          {!data ? ' ' : restantes === 0 ? 'Rien en attente. Bon service !' : `${restantes} chose${restantes > 1 ? 's' : ''} à régler avant le coup de feu.`}
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 desk:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] desk:gap-6">
        {/* ─── Chiffre du jour ─── */}
        <section aria-labelledby="ca" className="animate-rise rounded-card bg-surface p-5 shadow-card ring-1 ring-inset ring-line [animation-delay:60ms]">
          <div className="flex items-start justify-between gap-3">
            <h2 id="ca" className="text-sm font-semibold text-muted">Chiffre du jour</h2>
            {partObjectif !== null && <Badge ton={partObjectif >= 1 ? 'conforme' : 'marque'}>{Math.round(partObjectif * 100)} % de l'objectif</Badge>}
          </div>
          {ventesJour ? (
            <>
              <p className="display tabular mt-2 text-[2.5rem] text-craie">{euros(ventesJour.montant)}</p>
              <p className="mt-1 text-sm text-muted">
                Objectif {euros(ventesJour.objectif)}
                {memeJourSemaineDerniere?.montant ? ` · ${nomJourDernier} dernier : ${euros(memeJourSemaineDerniere.montant)}` : ''}
              </p>
              <Progression valeur={ventesJour.montant / ventesJour.objectif} label="Progression vers l'objectif du jour" className="mt-4" />
              <div className="mt-5 flex h-16 items-end gap-1.5" aria-hidden>
                {data!.ventes.slice(-7).map((v, i, arr) => (
                  <div key={v.jour} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className={cn('w-full rounded-t-[3px] transition-[height] duration-700 ease-out-soft', i === arr.length - 1 ? 'bg-prune' : 'bg-craie/10')}
                      style={{ height: `${Math.max(6, (v.montant / maxVente) * 48)}px` }}
                    />
                    <span className="text-[0.625rem] uppercase text-muted">{new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow' }).format(dateDe(v.jour))}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Squelette className="mt-3 h-36" />
          )}
        </section>

        {/* ─── À faire ─── */}
        <section aria-labelledby="afaire" className="animate-rise [animation-delay:100ms]">
          <AFaire taches={taches} restantes={restantes} chargee={!!data} />
        </section>
      </div>

      {/* ─── Espaces de travail ─── */}
      <section aria-labelledby="espaces">
        <TitreSection id="espaces">Espaces de travail</TitreSection>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 desk:grid-cols-4">
          {tuiles.map((t, i) => (
            <Tuile key={t.to} {...t} chargee={!!data} delai={i * 40} />
          ))}
        </div>
      </section>

      {/* ─── Équipe ─── */}
      <section aria-labelledby="equipe">
        <TitreSection id="equipe" apres={<Link to="/planning" className="text-sm font-semibold text-prune hover:underline">Planning</Link>}>
          Équipe aujourd'hui
        </TitreSection>
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-inset ring-line">
          {!data && <li className="p-4"><Squelette className="h-24" /></li>}
          {presences.map(({ c, e, s }) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <Pastille taille={32} ton={s === 'en-retard' ? 'brique-soft' : s === 'en-poste' ? 'prune-soft' : 'neutre'}>{e?.prenom[0]}</Pastille>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{e?.prenom}</p>
                <p className="text-sm text-muted">{c.poste} · {c.debut} – {c.fin}</p>
              </div>
              <Badge ton={s === 'en-retard' ? 'alerte' : s === 'en-poste' ? 'conforme' : 'neutre'}>
                {{ 'en-poste': 'En poste', 'en-retard': 'En retard', 'a-venir': 'À venir', parti: 'Parti', absent: 'Absent' }[s]}
              </Badge>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Tuile({ to, icone: Icone, titre, valeur, libelle, urgent, chargee, delai }: { to: string; icone: LucideIcon; titre: string; valeur: number; libelle: string; urgent: boolean; chargee: boolean; delai: number }) {
  return (
    <Link
      to={to}
      style={{ animationDelay: `${delai}ms` }}
      className="group flex min-h-[72px] animate-rise items-center gap-3 rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line transition-shadow hover:ring-line-strong"
    >
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-field bg-prune-soft text-prune">
        <Icone className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-craie">{titre}</span>
        <span className={cn('block truncate text-sm', urgent ? 'font-medium text-brique' : 'text-muted')}>
          <span className="tabular">{chargee ? valeur : '–'}</span> {libelle}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

function AFaire({ taches, restantes, chargee }: { taches: Array<{ texte: string; to: string; fait?: boolean; urgent?: boolean }>; restantes: number; chargee: boolean }) {
  return (
    <div className="h-full rounded-card bg-surface shadow-card ring-1 ring-inset ring-line">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 id="afaire" className="font-semibold text-craie">À faire aujourd'hui</h2>
        {chargee && <Badge ton={restantes ? 'afaire' : 'conforme'}>{restantes ? `${restantes} restante${restantes > 1 ? 's' : ''}` : 'Terminé'}</Badge>}
      </div>
      <ul className="divide-y divide-line">
        {!chargee && <li className="p-4"><Squelette className="h-32" /></li>}
        {chargee && taches.length === 0 && <li className="px-5 py-6 text-sm text-muted">Tout est fait. Bon service !</li>}
        {taches.map((t) => (
          <li key={t.texte}>
            <Link to={t.to} className="flex min-h-12 items-center gap-3 px-5 py-2.5 transition-colors hover:bg-creme">
              <span
                aria-hidden
                className={cn('inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px] ring-[1.5px] ring-inset', t.fait ? 'bg-prune text-white ring-prune' : 'ring-line-strong')}
              >
                {t.fait && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className={cn('min-w-0 flex-1 truncate text-[0.9375rem]', t.fait ? 'text-muted line-through' : 'text-craie')}>
                {t.texte}
                <span className="sr-only">{t.fait ? ' (fait)' : t.urgent ? ' (urgent)' : ''}</span>
              </span>
              {t.urgent && !t.fait && <Badge ton="alerte">Urgent</Badge>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
