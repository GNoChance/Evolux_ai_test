/**
 * Onglet Réservations (équipe), sur le modèle du module Réservation d'Evolux-AI :
 * « Aujourd'hui » (un service à la fois, groupé par créneau, une action rapide par réservation), « Plan », « Clients ».
 */
import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AlertTriangle, Armchair, BookX, CheckCheck, Ellipsis, Globe, Mail, Phone, Plus, RotateCcw, Search, Store, UserCheck, UserPlus, UserX, Volume2, VolumeX } from 'lucide-react';
import type { StatsClient } from '@/data/clients';
import { conflitsDuJour, occupante } from '@/data/plan';
import { actionsCarte, couvertsReserves, LIBELLES_STATUT, normaliserTelephone, serviceDe, transitionsDe, type ActionCarte } from '@/data/reservations';
import { ajouterJours, jourDe, jourLong, lundiDe } from '@/data/rules';
import type { Jour, Origine, Reservation, Service, StatutReservation, TableSalle } from '@/data/schemas';
import { services } from '@/data/services';
import { useData, useMaintenant, usePageVisible } from '@/data/useData';
import { Feuille } from '@/design/Feuille';
import { Badge, Bouton, classesBouton, cn, EnTetePage, Segmente, Squelette, TitreSection, Vide, type TonBadge } from '@/design/ui';
import { activerSon, useSonActive } from '@/pwa/son';
import { useRetours } from '@/pwa/Ticket';
import { AjoutReservation } from './AjoutReservation';
import { BandeJours, champ } from './champs';
import { ClientsVue } from './ClientsVue';
import { FicheClientFeuille, pluriel, telAffiche } from './FicheClient';
import { PassageFeuille } from './PassageFeuille';
import { PlacerFeuille } from './PlacerFeuille';
import { PlanVue } from './PlanVue';

const TONS: Record<StatutReservation, TonBadge> = { confirmee: 'neutre', arrivee: 'afaire', installee: 'marque', terminee: 'conforme', absente: 'alerte', annulee: 'neutre' };
const FINAL = (r: Reservation) => r.statut === 'terminee' || r.statut === 'annulee';
const ORIGINES: Record<Origine, { label: string; Icone: typeof Globe }> = {
  'en-ligne': { label: 'Réservée en ligne', Icone: Globe },
  telephone: { label: 'Réservée par téléphone', Icone: Phone },
  'sur-place': { label: 'Réservée sur place', Icone: Store },
  passage: { label: 'Passage', Icone: UserPlus },
};
const DELAI_VUE_MS = 3000;
const estJour = (j: string | null): j is Jour => !!j && /^\d{4}-\d{2}-\d{2}$/.test(j);
const sansAccents = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const heureDe = (iso?: string) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '');

type Vue = 'jour' | 'plan' | 'clients';

export function ReservationsPage() {
  const maintenant = useMaintenant();
  const auj = jourDe(maintenant);
  const [params, setParams] = useSearchParams();
  const jourParam = params.get('jour');
  const jour = estJour(jourParam) ? jourParam : auj;
  const vueParam = params.get('vue');
  const vue: Vue = vueParam === 'clients' || vueParam === 'plan' ? vueParam : 'jour';
  const serviceParam = params.get('service');
  const serviceDemande: Service | null = serviceParam === 'midi' || serviceParam === 'soir' ? serviceParam : null;
  // Le jour et la vue voyagent ensemble dans l'adresse : changer l'un garde l'autre.
  const naviguer = (j: Jour, v: Vue) => setParams({ ...(j === auj ? {} : { jour: j }), ...(v === 'jour' ? {} : { vue: v }) }, { replace: true });
  const setJour = (j: Jour) => naviguer(j, vue);
  const [ajout, setAjout] = useState(false);
  const [passage, setPassage] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);
  const son = useSonActive();

  const lundi = lundiDe(jour);
  const { data } = useData(async () => {
    const [reservations, couverts, stats, tables] = await Promise.all([
      services.reservations.duJour(jour),
      services.reservations.couvertsParJour(lundi, ajouterJours(lundi, 6)),
      services.clients.stats(),
      services.carte.tables(),
    ]);
    return { reservations, couverts, stats, tables, conflits: conflitsDuJour(reservations) };
  }, [jour, lundi]);

  // Les réservations en ligne pas encore vues sont marquées vues après quelques secondes à l'écran,
  // jamais pendant que l'onglet est en arrière-plan (sinon le badge disparaît avant qu'on le voie).
  const visible = usePageVisible();
  const cleNonVues = (data?.reservations.filter((r) => r.origine === 'en-ligne' && !r.vueLe).map((r) => r.id) ?? []).join(',');
  useEffect(() => {
    if (!cleNonVues || !visible) return;
    const t = setTimeout(() => void services.reservations.marquerVues(cleNonVues.split(',')), DELAI_VUE_MS);
    return () => clearTimeout(t);
  }, [cleNonVues, visible]);

  return (
    <div className="space-y-6">
      <EnTetePage
        surtitre={<span className="inline-block first-letter:uppercase">{jour === auj ? `Aujourd'hui, ${jourLong(jour)}` : jourLong(jour)}</span>}
        titre="Réservations"
        actions={
          <>
            <Bouton
              variante="fantome"
              carre
              aria-label={son ? 'Son des nouvelles réservations : activé (couper)' : 'Son des nouvelles réservations : coupé (activer)'}
              aria-pressed={son}
              onClick={() => activerSon(!son)}
            >
              {son ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            </Bouton>
            <Bouton variante="secondaire" icone={<UserPlus className="size-5" />} onClick={() => setPassage(true)}>
              Passage
            </Bouton>
            <Bouton icone={<Plus className="size-5" />} onClick={() => setAjout(true)}>
              Ajouter
            </Bouton>
          </>
        }
      />

      <Segmente<Vue>
        label="Vue"
        valeur={vue}
        onChange={(v) => naviguer(jour, v)}
        options={[
          { valeur: 'jour', label: jour === auj ? "Aujourd'hui" : 'Ce jour-là' },
          { valeur: 'plan', label: 'Plan' },
          { valeur: 'clients', label: 'Clients' },
        ]}
      />

      {vue === 'clients' ? (
        <ClientsVue />
      ) : (
        <>
          <div className="space-y-2">
            <BandeJours label="Semaine" debut={lundi} nbJours={7} valeur={jour} onChange={setJour} sousTitre={(j) => (data ? `${data.couverts[j] ?? 0} couv.` : '…')} />
            <div className="flex gap-2">
              <Bouton variante="fantome" taille="s" onClick={() => setJour(ajouterJours(jour, -7))}>← Semaine précédente</Bouton>
              {lundi !== lundiDe(auj) && <Bouton variante="secondaire" taille="s" onClick={() => setJour(auj)}>Aujourd'hui</Bouton>}
              <Bouton variante="fantome" taille="s" onClick={() => setJour(ajouterJours(jour, 7))} className="ml-auto">Semaine suivante →</Bouton>
            </div>
          </div>

          {!data && <Squelette className="h-64" />}
          {data && vue === 'plan' && <PlanVue key={jour} jour={jour} maintenant={maintenant} duJour={data.reservations} tables={data.tables} />}
          {data && vue === 'jour' && (
            <JourVue key={`${jour}-${serviceDemande}`} jour={jour} serviceDemande={serviceDemande} maintenant={maintenant} reservations={data.reservations} cartes={{ maintenant, stats: data.stats, onFiche: setFiche, tables: data.tables, duJour: data.reservations, conflits: data.conflits }} />
          )}
        </>
      )}

      <FicheClientFeuille telephone={fiche} onFermer={() => setFiche(null)} />
      <AjoutReservation ouverte={ajout} onFermer={() => setAjout(false)} jourInitial={jour} />
      <PassageFeuille ouverte={passage} onFermer={() => setPassage(false)} tables={data?.tables ?? []} />
    </div>
  );
}

type PropsCartes = {
  maintenant: Date;
  stats: Record<string, StatsClient>;
  onFiche: (telephone: string) => void;
  tables: TableSalle[];
  duJour: Reservation[];
  conflits: Set<string>;
};

/** Service affiché au départ : celui en cours aujourd'hui (le midi jusqu'à 15 h), le soir les autres jours. */
const serviceInitial = (jour: Jour, maintenant: Date): Service => (jour === jourDe(maintenant) && maintenant.getHours() < 15 ? 'midi' : 'soir');

function JourVue({ jour, serviceDemande, maintenant, reservations, cartes }: { jour: Jour; serviceDemande: Service | null; maintenant: Date; reservations: Reservation[]; cartes: PropsCartes }) {
  const id = useId();
  // « Voir » depuis une notification ouvre le service de la réservation ; sinon celui en cours.
  const [service, setService] = useState<Service>(() => serviceDemande ?? serviceInitial(jour, maintenant));
  const [recherche, setRecherche] = useState('');
  const [aPlacerSeul, setAPlacerSeul] = useState(false);

  const q = recherche.trim();
  const qTexte = sansAccents(q);
  const qChiffres = q.replace(/\D/g, '');
  const enRecherche = q.length >= 2;
  const trouve = (r: Reservation) => sansAccents(r.nom).includes(qTexte) || (qChiffres.length >= 2 && normaliserTelephone(r.telephone).includes(qChiffres));

  const duService = reservations.filter((r) => r.service === service);
  const aPlacer = (r: Reservation) => occupante(r) && !r.tableIds?.length;
  const couverts = couvertsReserves(reservations, jour, service);
  const nbResas = duService.filter((r) => r.statut !== 'annulee' && r.statut !== 'absente').length;
  const nbAPlacer = duService.filter(aPlacer).length;

  // En recherche : tout le jour, les deux services ; sinon le service choisi, sans les terminées et annulées.
  const visibles = enRecherche ? reservations.filter(trouve) : duService.filter((r) => !FINAL(r) && (!aPlacerSeul || aPlacer(r)));
  const finies = enRecherche ? [] : duService.filter(FINAL);
  const creneaux = [...new Set(visibles.map((r) => r.heure))].sort();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmente<Service>
          label="Service"
          valeur={service}
          onChange={setService}
          options={[
            { valeur: 'midi', label: 'Midi' },
            { valeur: 'soir', label: 'Soir' },
          ]}
        />
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id={`${id}-q`}
            type="search"
            aria-label="Rechercher une réservation (nom ou téléphone)"
            placeholder="Nom ou téléphone"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className={cn(champ, 'pl-9 placeholder:font-normal placeholder:text-muted/70')}
          />
        </div>
      </div>

      {!enRecherche && (
        <dl className="grid grid-cols-3 gap-2">
          <Indicateur label="Couverts" valeur={couverts} />
          <Indicateur label="Réservations" valeur={nbResas} />
          <button
            type="button"
            aria-pressed={aPlacerSeul}
            onClick={() => setAPlacerSeul((v) => !v)}
            className={cn('rounded-card px-3 py-2.5 text-left shadow-card ring-1 ring-inset transition-colors', aPlacerSeul ? 'bg-prune-soft ring-prune/40' : 'bg-surface ring-line hover:ring-line-strong')}
          >
            <dt className="text-xs font-semibold text-muted">À placer{aPlacerSeul ? ' · filtre' : ''}</dt>
            <dd className={cn('tabular text-xl font-semibold', nbAPlacer ? 'text-prune' : 'text-craie')}>{nbAPlacer}</dd>
          </button>
        </dl>
      )}

      {visibles.length === 0 && (
        <Vide
          icone={<BookX className="size-8" />}
          titre={enRecherche ? 'Aucune réservation trouvée' : aPlacerSeul ? 'Tout est placé' : duService.length ? 'Rien en cours' : 'Aucune réservation pour ce service'}
          texte={enRecherche ? 'La recherche porte sur le midi et le soir de ce jour.' : aPlacerSeul ? 'Chaque réservation de ce service a sa table.' : 'Les réservations en ligne et par téléphone apparaîtront ici.'}
        />
      )}

      {creneaux.map((h) => {
        const ici = visibles.filter((r) => r.heure === h);
        const couv = ici.filter((r) => r.statut !== 'annulee' && r.statut !== 'absente').reduce((s, r) => s + r.personnes, 0);
        return (
          <section key={h} aria-labelledby={`${id}-${h}`} className="space-y-2">
            <TitreSection id={`${id}-${h}`} apres={<span className="tabular text-sm text-muted">{pluriel(couv, 'couvert')}</span>}>
              {enRecherche ? `${serviceDe(h) === 'midi' ? 'Midi' : 'Soir'} · ${h}` : h}
            </TitreSection>
            <ul className="space-y-2">
              {ici.map((r) => (
                <li key={r.id}>
                  <CarteReservation r={r} {...cartes} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {finies.length > 0 && (
        <details className="group rounded-card bg-surface ring-1 ring-inset ring-line">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-muted">
            Terminées et annulées ({finies.length})
            <span className="transition-transform group-open:rotate-90" aria-hidden>
              ›
            </span>
          </summary>
          <ul className="space-y-2 p-2 pt-0">
            {finies.map((r) => (
              <li key={r.id}>
                <CarteReservation r={r} {...cartes} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Indicateur({ label, valeur }: { label: string; valeur: number }) {
  return (
    <div className="rounded-card bg-surface px-3 py-2.5 shadow-card ring-1 ring-inset ring-line">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="tabular text-xl font-semibold">{valeur}</dd>
    </div>
  );
}

/** Ce que dit la notification après un changement de statut (et qu'on peut défaire 5 s). */
const APRES: Record<StatutReservation, string> = {
  confirmee: 'Réservation rouverte',
  arrivee: 'Client arrivé',
  installee: 'Clients installés',
  terminee: 'Table terminée',
  absente: 'Marquée absente',
  annulee: 'Réservation annulée',
};
const ACTIONS: Record<Exclude<ActionCarte, 'appeler' | 'placer'>, { label: string; Icone: typeof UserCheck; statut: StatutReservation }> = {
  arriver: { label: 'Client arrivé', Icone: UserCheck, statut: 'arrivee' },
  installer: { label: 'Installer', Icone: Armchair, statut: 'installee' },
  terminer: { label: 'Terminer', Icone: CheckCheck, statut: 'terminee' },
  absente: { label: 'Absente', Icone: UserX, statut: 'absente' },
  rouvrir: { label: 'Rouvrir', Icone: RotateCcw, statut: 'confirmee' },
};
/** Libellé d'une transition proposée dans le menu « ⋯ ». */
const VERS: Partial<Record<StatutReservation, string>> = { arrivee: 'Client arrivé', installee: 'Installer', terminee: 'Terminer', absente: 'Client absent', confirmee: 'Rouvrir' };

/**
 * Carte d'une réservation, pensée pour le plein service : le geste du moment en gros (48 px),
 * le reste dans « ⋯ ». Chaque changement est immédiat et se défait pendant 5 s depuis la notification.
 */
function CarteReservation({ r, maintenant, stats, onFiche, tables, duJour, conflits }: { r: Reservation } & PropsCartes) {
  const { notifier, retirer } = useRetours();
  const [menu, setMenu] = useState(false);
  const [placer, setPlacer] = useState(false);
  const [annuler, setAnnuler] = useState(false);
  const [motif, setMotif] = useState('');
  const final = FINAL(r);
  const nouvelle = r.origine === 'en-ligne' && !r.vueLe;
  const { label: origineLabel, Icone: Origine } = ORIGINES[r.origine] ?? ORIGINES.telephone;
  const { principale, secondaire } = actionsCarte(r, maintenant);
  const suivi = r.telephone ? stats[normaliserTelephone(r.telephone)] : undefined;
  const nomsTables = (r.tableIds ?? []).map((id) => tables.find((t) => t.id === id)?.nom ?? id).join(' + ');
  const enConflit = conflits.has(r.id);
  const autres = transitionsDe(r.statut).filter((s) => s !== 'annulee' && VERS[s] && !(s === 'installee' && !r.tableIds?.length));

  const changer = async (statut: StatutReservation, options: { motif?: string } = {}) => {
    setMenu(false);
    if (statut === 'installee' && !r.tableIds?.length) {
      setPlacer(true); // installer sans table : on choisit d'abord la table (« Placer et installer »)
      return;
    }
    const avant = r.statut;
    try {
      await services.reservations.changerStatut(r.id, statut, options);
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Action impossible', texte: e instanceof Error ? e.message : String(e) });
      return;
    }
    const id = notifier({
      type: 'valide',
      titre: APRES[statut],
      texte: `${r.nom}, ${r.personnes} pers. à ${r.heure}`,
      action: {
        label: 'Annuler',
        onClick: () => {
          retirer(id);
          services.reservations.revenir(r.id, statut, avant).catch((e: unknown) => notifier({ type: 'alerte', titre: 'Retour impossible', texte: e instanceof Error ? e.message : String(e) }));
        },
      },
    });
  };

  const bouton = (a: ActionCarte, rang: 'principale' | 'secondaire') => {
    const variante = rang === 'principale' ? 'primaire' : 'secondaire';
    if (a === 'appeler')
      return (
        <a key={a} href={`tel:${r.telephone}`} className={cn(classesBouton({ variante, taille: 'l' }), 'flex-1')}>
          <Phone className="size-5" aria-hidden />
          Appeler
        </a>
      );
    if (a === 'placer')
      return (
        <Bouton key={a} variante={variante} taille="l" icone={<Armchair className="size-5" aria-hidden />} className="flex-1" onClick={() => setPlacer(true)}>
          Placer
        </Bouton>
      );
    const { label, Icone, statut } = ACTIONS[a];
    return (
      <Bouton key={a} variante={variante} taille="l" icone={<Icone className="size-5" aria-hidden />} className="flex-1" onClick={() => void changer(statut)}>
        {label}
      </Bouton>
    );
  };

  const plus = (
    <Bouton variante="fantome" taille="l" carre className={principale || secondaire ? undefined : '-mb-2 -mr-2'} aria-label={`Plus d'actions pour ${r.nom}, ${r.heure}`} onClick={() => setMenu(true)}>
      <Ellipsis className="size-5" aria-hidden />
    </Bouton>
  );
  const depuis =
    r.statut === 'installee' ? `installée à ${heureDe(r.installeeLe)}` : r.statut === 'arrivee' ? `arrivée à ${heureDe(r.arriveeLe)}` : r.statut === 'terminee' && r.termineeLe ? `terminée à ${heureDe(r.termineeLe)}` : '';

  return (
    <div className={cn('rounded-card bg-surface p-3 shadow-card ring-1 ring-inset', nouvelle ? 'ring-prune/40' : 'ring-line', final && 'opacity-75')}>
      <div className="flex items-start gap-3">
        <span className={cn('tabular w-12 shrink-0 pt-0.5 text-[0.9375rem] font-semibold', r.statut === 'annulee' && 'line-through')}>{r.heure}</span>
        <div className="min-w-0 flex-1">
          <p className={cn('flex flex-wrap items-center gap-x-2 font-semibold', r.statut === 'annulee' && 'line-through')}>
            {r.telephone ? (
              <button type="button" onClick={() => onFiche(r.telephone)} className="-my-1 rounded-field py-1 text-left underline decoration-line-strong underline-offset-4 hover:decoration-prune">
                {r.nom}
              </button>
            ) : (
              r.nom
            )}
            <span className="tabular font-normal text-muted">{r.personnes} pers.</span>
            {nomsTables ? <span className="font-medium text-prune">{nomsTables}</span> : occupante(r) && <span className="text-sm font-medium text-ambre">À placer</span>}
          </p>
          {enConflit && (
            <p className="flex items-center gap-1 text-sm font-semibold text-brique">
              <AlertTriangle className="size-4" aria-hidden />
              Table déjà prise à cette heure
            </p>
          )}
          {suivi && (suivi.visites > 0 || suivi.noShows > 0) && (
            <p className="text-sm">
              {suivi.visites > 0 && <span className="text-olive">{pluriel(suivi.visites, 'visite')}</span>}
              {suivi.visites > 0 && suivi.noShows > 0 && <span className="text-muted"> · </span>}
              {suivi.noShows > 0 && <span className="font-medium text-brique">{pluriel(suivi.noShows, 'absence')}</span>}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
            <Origine className="size-3.5 shrink-0" aria-hidden />
            <span className="sr-only">{origineLabel}</span>
            <span className="tabular whitespace-nowrap">{r.telephone ? telAffiche(r.telephone) : origineLabel}</span>
            {depuis && <span className="whitespace-nowrap">· {depuis}</span>}
          </p>
          {r.email && (
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
              <Mail className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{r.email}</span>
            </p>
          )}
          {r.note && <p className="mt-1 text-sm text-craie">« {r.note} »</p>}
          {r.statut === 'annulee' && r.motifAnnulation && <p className="mt-1 text-sm text-muted">Motif : {r.motifAnnulation}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {nouvelle && <Badge ton="marque">Nouvelle</Badge>}
          <Badge ton={TONS[r.statut] ?? 'neutre'}>{LIBELLES_STATUT[r.statut] ?? r.statut}</Badge>
          {!principale && !secondaire && plus}
        </div>
      </div>
      {(principale || secondaire) && (
        <div className="mt-3 flex items-center gap-2">
          {secondaire && bouton(secondaire, 'secondaire')}
          {principale && bouton(principale, 'principale')}
          {plus}
        </div>
      )}

      <Feuille
        ouverte={menu}
        onFermer={() => {
          setMenu(false);
          setAnnuler(false);
        }}
        surtitre={`${r.heure} · ${r.personnes} pers. · ${LIBELLES_STATUT[r.statut] ?? r.statut}`}
        titre={r.nom}
      >
        <div className="flex flex-col gap-2">
          {r.email && (
            <p className="mb-1 text-sm text-muted">
              {r.consentementLe ? `Accepte de recevoir nos nouvelles par e-mail (depuis le ${new Date(r.consentementLe).toLocaleDateString('fr-FR')}).` : 'N’a pas accepté de recevoir nos nouvelles par e-mail.'}
            </p>
          )}
          {r.telephone && (
            <a href={`tel:${r.telephone}`} className={classesBouton({ variante: 'secondaire', taille: 'l', plein: true })}>
              <Phone className="size-5" aria-hidden />
              Appeler le {telAffiche(r.telephone)}
            </a>
          )}
          {occupante(r) && (
            <Bouton
              variante="secondaire"
              taille="l"
              plein
              onClick={() => {
                setMenu(false);
                setPlacer(true);
              }}
            >
              {nomsTables ? `Changer de table (${nomsTables})` : 'Choisir une table'}
            </Bouton>
          )}
          {autres.map((s) => (
            <Bouton key={s} variante="secondaire" taille="l" plein onClick={() => void changer(s)}>
              {VERS[s]}
            </Bouton>
          ))}
          {transitionsDe(r.statut).includes('annulee') &&
            (annuler ? (
              <div className="mt-2 space-y-2 rounded-field bg-brique-soft p-3">
                <label htmlFor={`motif-${r.id}`} className="block text-sm font-semibold text-brique">
                  Motif <span className="font-normal">(facultatif)</span>
                </label>
                <input id={`motif-${r.id}`} value={motif} maxLength={120} onChange={(e) => setMotif(e.target.value)} placeholder="Le client a appelé, empêchement…" className={champ} />
                <div className="flex gap-2">
                  <Bouton variante="secondaire" taille="l" className="flex-1" onClick={() => setAnnuler(false)}>
                    Garder
                  </Bouton>
                  <Bouton variante="danger" taille="l" className="flex-1" onClick={() => void changer('annulee', { motif }).then(() => setAnnuler(false))}>
                    Annuler la réservation
                  </Bouton>
                </div>
              </div>
            ) : (
              <Bouton variante="danger" taille="l" plein className="mt-2" onClick={() => setAnnuler(true)}>
                Annuler la réservation
              </Bouton>
            ))}
          {final && <p className="text-sm text-muted">Réservation {(LIBELLES_STATUT[r.statut] ?? r.statut).toLowerCase()} : elle ne peut plus changer d’état.</p>}
          {!!r.historique?.length && (
            <details className="mt-3 rounded-field ring-1 ring-inset ring-line">
              <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 text-sm font-semibold text-muted">Historique ({r.historique.length})</summary>
              <ol className="space-y-1 px-3 pb-3 text-sm">
                {[...r.historique].reverse().map((h, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="tabular shrink-0 text-muted">{heureDe(h.a)}</span>
                    <span>{h.texte}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      </Feuille>
      <PlacerFeuille r={placer ? r : null} tables={tables} duJour={duJour} onFermer={() => setPlacer(false)} />
    </div>
  );
}
