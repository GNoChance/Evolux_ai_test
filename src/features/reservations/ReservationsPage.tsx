/** Onglet Réservations (équipe) : réservations d'un jour par service, jauge de couverts, statuts. */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookX, Globe, Phone, Plus } from 'lucide-react';
import { couvertsReserves, REGLES, SERVICES } from '@/data/reservations';
import { ajouterJours, jourDe, jourLong, lundiDe } from '@/data/rules';
import type { Jour, Reservation, Service, StatutReservation } from '@/data/schemas';
import { services } from '@/data/services';
import { useData, useMaintenant, usePageVisible } from '@/data/useData';
import { Badge, Bouton, cn, EnTetePage, Progression, Squelette, TitreSection, Vide, type TonBadge } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';
import { AjoutReservation } from './AjoutReservation';
import { BandeJours } from './champs';

const STATUTS: Record<StatutReservation, { label: string; ton: TonBadge }> = {
  confirmee: { label: 'Confirmée', ton: 'neutre' },
  venue: { label: 'Venue', ton: 'conforme' },
  'no-show': { label: 'Pas venue', ton: 'alerte' },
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
  const setJour = (j: Jour) => setParams(j === auj ? {} : { jour: j }, { replace: true });
  const [ajout, setAjout] = useState(false);

  const lundi = lundiDe(jour);
  const { data } = useData(async () => {
    const [reservations, couverts] = await Promise.all([services.reservations.duJour(jour), services.reservations.couvertsParJour(lundi, ajouterJours(lundi, 6))]);
    return { reservations, couverts };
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

      <div className="space-y-2">
        <BandeJours label="Semaine" debut={lundi} nbJours={7} valeur={jour} onChange={setJour} sousTitre={(j) => (data ? `${data.couverts[j] ?? 0} couv.` : '…')} />
        <div className="flex gap-2">
          <Bouton variante="fantome" taille="s" onClick={() => setJour(ajouterJours(jour, -7))}>← Semaine précédente</Bouton>
          {lundi !== lundiDe(auj) && <Bouton variante="secondaire" taille="s" onClick={() => setJour(auj)}>Aujourd'hui</Bouton>}
          <Bouton variante="fantome" taille="s" onClick={() => setJour(ajouterJours(jour, 7))} className="ml-auto">Semaine suivante →</Bouton>
        </div>
      </div>

      {!data && <Squelette className="h-64" />}
      {data && data.reservations.length === 0 && <Vide icone={<BookX className="size-8" />} titre="Aucune réservation" texte="Les réservations en ligne et par téléphone apparaîtront ici." />}
      {data && data.reservations.length > 0 && (
        <>
          <p className="text-sm text-muted">{total} couverts réservés ce jour-là</p>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-8 desk:grid-cols-2 desk:gap-6">
            {SERVICES.map((sv) => (
              <SectionService key={sv} service={sv} jour={jour} reservations={data.reservations.filter((r) => r.service === sv)} />
            ))}
          </div>
        </>
      )}

      <AjoutReservation ouverte={ajout} onFermer={() => setAjout(false)} jourInitial={jour} />
    </div>
  );
}

function SectionService({ service, jour, reservations }: { service: Service; jour: Jour; reservations: Reservation[] }) {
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
              <LigneReservation r={r} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LigneReservation({ r }: { r: Reservation }) {
  const { notifier } = useRetours();
  const annulee = r.statut === 'annulee';
  const nouvelle = r.origine === 'en-ligne' && !r.vueLe;
  const Origine = r.origine === 'en-ligne' ? Globe : Phone;

  const changer = async (statut: StatutReservation, titre: string) => {
    try {
      await services.reservations.changerStatut(r.id, statut);
      notifier({ type: 'valide', titre, texte: `${r.nom}, ${r.personnes} pers. à ${r.heure}` });
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Action impossible', texte: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <div className={cn('rounded-card bg-surface p-3 pr-4 shadow-card ring-1 ring-inset', nouvelle ? 'ring-prune/40' : 'ring-line', annulee && 'opacity-60')}>
      <div className="flex items-start gap-3">
        <span className={cn('tabular w-12 shrink-0 pt-0.5 text-[0.9375rem] font-semibold', annulee && 'line-through')}>{r.heure}</span>
        <div className="min-w-0 flex-1">
          <p className={cn('flex flex-wrap items-center gap-x-2 font-semibold', annulee && 'line-through')}>
            {r.nom}
            <span className="tabular font-normal text-muted">{r.personnes} pers.</span>
          </p>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Origine className="size-3.5 shrink-0" aria-hidden />
            <span className="sr-only">{r.origine === 'en-ligne' ? 'Réservée en ligne' : 'Réservée par téléphone'}</span>
            <span className="tabular">{/^0\d{9}$/.test(r.telephone) ? r.telephone.replace(/(\d{2})(?=\d)/g, '$1 ') : r.telephone}</span>
          </p>
          {r.note && <p className="mt-1 text-sm text-craie">« {r.note} »</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {nouvelle && <Badge ton="marque">Nouvelle</Badge>}
          <Badge ton={STATUTS[r.statut].ton}>{STATUTS[r.statut].label}</Badge>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap justify-end gap-1.5 border-t border-line pt-2">
        {annulee ? (
          <Bouton variante="fantome" taille="s" onClick={() => void changer('confirmee', 'Réservation rétablie')}>Rétablir</Bouton>
        ) : (
          <>
            {r.statut !== 'venue' && <Bouton variante="secondaire" taille="s" onClick={() => void changer('venue', 'Marquée venue')}>Venue</Bouton>}
            {r.statut !== 'no-show' && <Bouton variante="fantome" taille="s" onClick={() => void changer('no-show', 'Marquée pas venue')}>Pas venue</Bouton>}
            {r.statut !== 'confirmee' && <Bouton variante="fantome" taille="s" onClick={() => void changer('confirmee', 'Statut remis à confirmée')}>Remettre à confirmée</Bouton>}
            <Bouton variante="danger" taille="s" onClick={() => void changer('annulee', 'Réservation annulée')}>Annuler</Bouton>
          </>
        )}
      </div>
    </div>
  );
}
