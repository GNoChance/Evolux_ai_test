/** Onglet Réservations (équipe) : réservations d'un jour par service, jauge de couverts, statuts. */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AlertTriangle, BookX, Check, Ellipsis, Globe, Mail, Phone, Plus, RotateCcw, UserX } from 'lucide-react';
import { actionsCarte, couvertsReserves, normaliserTelephone, REGLES, SERVICES, type ActionCarte } from '@/data/reservations';
import { ajouterJours, jourDe, jourLong, lundiDe } from '@/data/rules';
import type { Jour, Reservation, Service, StatutReservation, TableSalle } from '@/data/schemas';
import { conflitsDuJour } from '@/data/plan';
import { services } from '@/data/services';
import { useData, useMaintenant, usePageVisible } from '@/data/useData';
import { Badge, Bouton, classesBouton, cn, EnTetePage, Progression, Segmente, Squelette, TitreSection, Vide, type TonBadge } from '@/design/ui';
import type { StatsClient } from '@/data/clients';
import { Feuille } from '@/design/Feuille';
import { useRetours } from '@/pwa/Ticket';
import { AjoutReservation } from './AjoutReservation';
import { BandeJours } from './champs';
import { ClientsVue } from './ClientsVue';
import { PlacerFeuille } from './PlacerFeuille';
import { PlanVue } from './PlanVue';
import { FicheClientFeuille, pluriel } from './FicheClient';

const STATUTS: Record<StatutReservation, { label: string; ton: TonBadge }> = {
  confirmee: { label: 'Confirmée', ton: 'neutre' },
  venue: { label: 'Venue', ton: 'conforme' },
  'no-show': { label: 'No-show', ton: 'alerte' },
  annulee: { label: 'Annulée', ton: 'neutre' },
};
const TITRES: Record<Service, string> = { midi: 'Midi', soir: 'Soir' };
const DELAI_VUE_MS = 3000;
const estJour = (j: string | null): j is Jour => !!j && /^\d{4}-\d{2}-\d{2}$/.test(j);

export function ReservationsPage() {
  const maintenant = useMaintenant();
  const auj = jourDe(maintenant);
  const [params, setParams] = useSearchParams();
  const jourParam = params.get('jour');
  const jour = estJour(jourParam) ? jourParam : auj;
  const vueParam = params.get('vue');
  const vue: Vue = vueParam === 'clients' || vueParam === 'plan' ? vueParam : 'reservations';
  // Le jour et la vue voyagent ensemble dans l'adresse : changer l'un garde l'autre.
  const naviguer = (j: Jour, v: Vue) => setParams({ ...(j === auj ? {} : { jour: j }), ...(v === 'reservations' ? {} : { vue: v }) }, { replace: true });
  const setJour = (j: Jour) => naviguer(j, vue);
  const [ajout, setAjout] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);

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
  const nonVues = data?.reservations.filter((r) => r.origine === 'en-ligne' && !r.vueLe).map((r) => r.id) ?? [];
  const cleNonVues = nonVues.join(',');
  useEffect(() => {
    if (!cleNonVues || !visible) return;
    const t = setTimeout(() => void services.reservations.marquerVues(cleNonVues.split(',')), DELAI_VUE_MS);
    return () => clearTimeout(t);
  }, [cleNonVues, visible]);

  const total = data ? SERVICES.reduce((s, sv) => s + couvertsReserves(data.reservations, jour, sv), 0) : 0;

  return (
    <div className="space-y-6">
      <EnTetePage
        surtitre={<span className="inline-block first-letter:uppercase">{jour === auj ? `Aujourd'hui, ${jourLong(jour)}` : jourLong(jour)}</span>}
        titre="Réservations"
        actions={<Bouton icone={<Plus className="size-5" />} onClick={() => setAjout(true)}>Ajouter</Bouton>}
      />

      <Segmente<Vue>
        label="Vue"
        valeur={vue}
        onChange={(v) => naviguer(jour, v)}
        options={[
          { valeur: 'reservations', label: 'Réservations' },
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
          {data && vue === 'reservations' && data.reservations.length === 0 && <Vide icone={<BookX className="size-8" />} titre="Aucune réservation" texte="Les réservations en ligne et par téléphone apparaîtront ici." />}
          {data && vue === 'reservations' && data.reservations.length > 0 && (
            <>
              <p className="text-sm text-muted">{total} couverts réservés ce jour-là</p>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-8 desk:grid-cols-2 desk:gap-6">
                {SERVICES.map((sv) => (
                  <SectionService
                    key={sv}
                    service={sv}
                    jour={jour}
                    maintenant={maintenant}
                    stats={data.stats}
                    onFiche={setFiche}
                    tables={data.tables}
                    duJour={data.reservations}
                    conflits={data.conflits}
                    reservations={data.reservations.filter((r) => r.service === sv)}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      <FicheClientFeuille telephone={fiche} onFermer={() => setFiche(null)} />

      <AjoutReservation ouverte={ajout} onFermer={() => setAjout(false)} jourInitial={jour} />
    </div>
  );
}

type Vue = 'reservations' | 'plan' | 'clients';

type PropsCartes = {
  maintenant: Date;
  stats: Record<string, StatsClient>;
  onFiche: (telephone: string) => void;
  tables: TableSalle[];
  duJour: Reservation[];
  conflits: Set<string>;
};

function SectionService({ service, jour, reservations, ...cartes }: { service: Service; jour: Jour; reservations: Reservation[] } & PropsCartes) {
  const capacite = REGLES.services[service].capacite;
  const couverts = couvertsReserves(reservations, jour, service);
  const taux = couverts / capacite;
  const id = `service-${service}`;
  return (
    <section aria-labelledby={id} className="space-y-3">
      <TitreSection id={id} apres={<span className={cn('tabular text-sm', taux > 1 ? 'font-semibold text-brique' : 'text-muted')}>{couverts} / {capacite} couverts</span>}>
        {TITRES[service]}
      </TitreSection>
      <Progression valeur={taux} ton={taux > 1 ? 'brique' : taux >= 0.9 ? 'orange' : 'prune'} label={`${TITRES[service]} : ${couverts} couverts sur ${capacite}`} />
      {reservations.length === 0 ? (
        <p className="rounded-card bg-surface px-4 py-5 text-sm text-muted ring-1 ring-inset ring-line">Aucune réservation pour ce service.</p>
      ) : (
        <ul className="space-y-2">
          {reservations.map((r, i) => (
            <li key={r.id} className="animate-rise" style={{ animationDelay: `${i * 30}ms` }}>
              <CarteReservation r={r} {...cartes} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Ce que dit la notification après un changement de statut (et qu'on peut défaire 5 s). */
const APRES: Record<StatutReservation, string> = {
  venue: 'Marquée arrivée',
  'no-show': 'Marquée no-show',
  confirmee: 'Remise à confirmée',
  annulee: 'Réservation annulée',
};
const ACTIONS: Record<Exclude<ActionCarte, 'appeler'>, { label: string; Icone: typeof Check; statut: StatutReservation }> = {
  arrives: { label: 'Arrivés', Icone: Check, statut: 'venue' },
  'no-show': { label: 'No-show', Icone: UserX, statut: 'no-show' },
  retablir: { label: 'Rétablir', Icone: RotateCcw, statut: 'confirmee' },
};
const telAffiche = (t: string) => (/^0\d{9}$/.test(t) ? t.replace(/(\d{2})(?=\d)/g, '$1 ') : t);

/**
 * Carte d'une réservation, pensée pour le plein service : un geste principal en gros (48 px),
 * le reste dans « ⋯ ». Chaque changement est immédiat et se défait pendant 5 s depuis la notification.
 */
function CarteReservation({ r, maintenant, stats, onFiche, tables, duJour, conflits }: { r: Reservation } & PropsCartes) {
  const { notifier, retirer } = useRetours();
  const [menu, setMenu] = useState(false);
  const [placer, setPlacer] = useState(false);
  const table = r.tableId ? tables.find((t) => t.id === r.tableId) : undefined;
  const enConflit = conflits.has(r.id);
  const annulee = r.statut === 'annulee';
  const nouvelle = r.origine === 'en-ligne' && !r.vueLe;
  const Origine = r.origine === 'en-ligne' ? Globe : Phone;
  const { principale, secondaire } = actionsCarte(r, maintenant);
  const suivi = r.telephone ? stats[normaliserTelephone(r.telephone)] : undefined;

  const changer = async (statut: StatutReservation) => {
    setMenu(false);
    const avant = r.statut;
    try {
      await services.reservations.changerStatut(r.id, statut);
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
          services.reservations.changerStatut(r.id, avant).catch((e: unknown) =>
            notifier({ type: 'alerte', titre: 'Retour impossible', texte: e instanceof Error ? e.message : String(e) }),
          );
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

  return (
    <div className={cn('rounded-card bg-surface p-3 shadow-card ring-1 ring-inset', nouvelle ? 'ring-prune/40' : 'ring-line', annulee && 'opacity-70')}>
      <div className="flex items-start gap-3">
        <span className={cn('tabular w-12 shrink-0 pt-0.5 text-[0.9375rem] font-semibold', annulee && 'line-through')}>{r.heure}</span>
        <div className="min-w-0 flex-1">
          <p className={cn('flex flex-wrap items-center gap-x-2 font-semibold', annulee && 'line-through')}>
            {r.telephone ? (
              <button type="button" onClick={() => onFiche(r.telephone)} className="-my-1 rounded-field py-1 text-left underline decoration-line-strong underline-offset-4 hover:decoration-prune">
                {r.nom}
              </button>
            ) : (
              r.nom
            )}
            <span className="tabular font-normal text-muted">{r.personnes} pers.</span>
            {table && <span className="font-medium text-prune">{table.nom}</span>}
          </p>
          {enConflit && (
            <p className="flex items-center gap-1 text-sm font-semibold text-brique">
              <AlertTriangle className="size-4" aria-hidden />
              {table?.nom ?? 'Table'} déjà prise à cette heure
            </p>
          )}
          {suivi && (suivi.visites > 0 || suivi.noShows > 0) && (
            <p className="text-sm">
              {suivi.visites > 0 && <span className="text-olive">{pluriel(suivi.visites, 'visite')}</span>}
              {suivi.visites > 0 && suivi.noShows > 0 && <span className="text-muted"> · </span>}
              {suivi.noShows > 0 && <span className="font-medium text-brique">{pluriel(suivi.noShows, 'no-show')}</span>}
            </p>
          )}
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Origine className="size-3.5 shrink-0" aria-hidden />
            <span className="sr-only">{r.origine === 'en-ligne' ? 'Réservée en ligne' : 'Réservée par téléphone'}</span>
            <span className="tabular">{telAffiche(r.telephone)}</span>
          </p>
          {r.email && (
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
              <Mail className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{r.email}</span>
            </p>
          )}
          {r.note &&<p className="mt-1 text-sm text-craie">« {r.note} »</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {nouvelle && <Badge ton="marque">Nouvelle</Badge>}
          <Badge ton={STATUTS[r.statut].ton}>{STATUTS[r.statut].label}</Badge>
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

      <Feuille ouverte={menu} onFermer={() => setMenu(false)} surtitre={`${r.heure} · ${r.personnes} pers.`} titre={r.nom}>
        <div className="flex flex-col gap-2">
          {r.email && (
            <p className="mb-1 text-sm text-muted">
              {r.consentementLe
                ? `Accepte de recevoir nos nouvelles par e-mail (depuis le ${new Date(r.consentementLe).toLocaleDateString('fr-FR')}).`
                : 'N’a pas accepté de recevoir nos nouvelles par e-mail.'}
            </p>
          )}
          {r.telephone && (
            <a href={`tel:${r.telephone}`} className={classesBouton({ variante: 'secondaire', taille: 'l', plein: true })}>
              <Phone className="size-5" aria-hidden />
              Appeler le {telAffiche(r.telephone)}
            </a>
          )}
          {!annulee && r.statut !== 'no-show' && (
            <Bouton
              variante="secondaire"
              taille="l"
              plein
              onClick={() => {
                setMenu(false);
                setPlacer(true);
              }}
            >
              {table ? `Changer de table (${table.nom})` : 'Choisir une table'}
            </Bouton>
          )}
          {r.statut !== 'venue' && !annulee && (
            <Bouton variante="secondaire" taille="l" plein onClick={() => void changer('venue')}>
              Marquer arrivée
            </Bouton>
          )}
          {r.statut !== 'no-show' && !annulee && (
            <Bouton variante="secondaire" taille="l" plein onClick={() => void changer('no-show')}>
              Marquer no-show
            </Bouton>
          )}
          {r.statut !== 'confirmee' && (
            <Bouton variante="secondaire" taille="l" plein onClick={() => void changer('confirmee')}>
              {annulee ? 'Rétablir la réservation' : 'Remettre à confirmée'}
            </Bouton>
          )}
          {!annulee && (
            <Bouton variante="danger" taille="l" plein className="mt-2" onClick={() => void changer('annulee')}>
              Annuler la réservation
            </Bouton>
          )}
        </div>
      </Feuille>
      <PlacerFeuille r={placer ? r : null} tables={tables} duJour={duJour} onFermer={() => setPlacer(false)} />
    </div>
  );
}
