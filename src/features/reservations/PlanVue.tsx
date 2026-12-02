/**
 * Vue « Plan » de l'onglet Réservations : les tables à un créneau donné (libre, réservée, en conflit)
 * et les réservations du service qui n'ont pas encore de table.
 */
import { useState } from 'react';
import { AlertTriangle, Users } from 'lucide-react';
import { etatTable } from '@/data/plan';
import { creneauxDuService, serviceDe } from '@/data/reservations';
import { jourDe } from '@/data/rules';
import type { Heure, Jour, Reservation, Service, TableSalle } from '@/data/schemas';
import { Badge, Bouton, cn, Segmente, TitreSection } from '@/design/ui';
import { PlacerFeuille } from './PlacerFeuille';

const active = (r: Reservation) => r.statut === 'confirmee' || r.statut === 'venue';
const enMinutes = (h: Heure) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

/** Créneau affiché au départ : celui en cours aujourd'hui, sinon le soir à 20:00. */
function creneauInitial(jour: Jour, maintenant: Date): { service: Service; heure: Heure } {
  if (jour === jourDe(maintenant)) {
    const h = `${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes() < 30 ? 0 : 30).padStart(2, '0')}`;
    const service = serviceDe(h) ?? (maintenant.getHours() < 15 ? 'midi' : 'soir');
    const heures = creneauxDuService(service);
    return { service, heure: heures.find((x) => enMinutes(x) >= enMinutes(h)) ?? heures.at(-1)! };
  }
  return { service: 'soir', heure: '20:00' };
}

export function PlanVue({ jour, maintenant, duJour, tables }: { jour: Jour; maintenant: Date; duJour: Reservation[]; tables: TableSalle[] }) {
  const [creneau, setCreneau] = useState(() => creneauInitial(jour, maintenant));
  const [aPlacer, setAPlacer] = useState<Reservation | null>(null);
  const { service, heure } = creneau;
  const heures = creneauxDuService(service);
  const sansTable = duJour.filter((r) => r.service === service && active(r) && !r.tableId).sort((a, b) => a.heure.localeCompare(b.heure));
  // La feuille suit la version à jour de la réservation (après un placement ailleurs, par exemple).
  const enCours = aPlacer ? (duJour.find((r) => r.id === aPlacer.id) ?? null) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmente<Service>
          label="Service"
          valeur={service}
          onChange={(s) => setCreneau({ service: s, heure: s === 'midi' ? '12:30' : '20:00' })}
          options={[
            { valeur: 'midi', label: 'Midi' },
            { valeur: 'soir', label: 'Soir' },
          ]}
        />
        <Segmente<Heure> label="Heure" valeur={heure} onChange={(h) => setCreneau({ service, heure: h })} options={heures.map((h) => ({ valeur: h, label: h }))} />
      </div>

      <section className="space-y-2" aria-labelledby="a-placer">
        <TitreSection id="a-placer" apres={<span className="text-sm text-muted">{sansTable.length}</span>}>
          À placer ce {service === 'midi' ? 'midi' : 'soir'}
        </TitreSection>
        {sansTable.length === 0 ? (
          <p className="rounded-card bg-surface px-4 py-4 text-sm text-muted ring-1 ring-inset ring-line">Toutes les réservations de ce service ont une table.</p>
        ) : (
          <ul className="space-y-2">
            {sansTable.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-card bg-surface px-3 py-2 shadow-card ring-1 ring-inset ring-line">
                <span className="tabular w-12 shrink-0 font-semibold">{r.heure}</span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">{r.nom}</span> <span className="text-muted">{r.personnes} pers.</span>
                </span>
                <Bouton taille="l" onClick={() => setAPlacer(r)}>
                  Placer
                </Bouton>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2" aria-labelledby="salle">
        <TitreSection id="salle">Salle à {heure}</TitreSection>
        <ul className="grid grid-cols-2 gap-3 desk:grid-cols-4">
          {tables.map((t) => {
            const { etat, reservations } = etatTable(t, duJour, jour, heure);
            const r = reservations[0];
            return (
              <li key={t.id}>
                <button
                  type="button"
                  disabled={etat === 'libre'}
                  onClick={() => r && setAPlacer(r)}
                  aria-label={etat === 'libre' ? `${t.nom}, libre` : `${t.nom} : ${reservations.map((x) => `${x.nom} ${x.personnes} personnes à ${x.heure}`).join(', ')}. Changer de table`}
                  className={cn(
                    'flex min-h-28 w-full flex-col items-start gap-1.5 rounded-card p-3 text-left shadow-card ring-1 ring-inset transition-shadow disabled:cursor-default',
                    etat === 'libre' && 'bg-surface ring-line',
                    etat === 'reservee' && 'bg-prune-soft ring-prune/30 hover:ring-prune/60',
                    etat === 'conflit' && 'bg-brique-soft ring-brique/50',
                  )}
                >
                  <span className="flex w-full items-start justify-between gap-2">
                    <span className="font-semibold">{t.nom}</span>
                    <span className="inline-flex items-center gap-1 text-sm text-muted">
                      <Users className="size-4" aria-hidden />
                      {t.places}
                    </span>
                  </span>
                  {etat === 'libre' && <Badge>Libre</Badge>}
                  {etat === 'conflit' && (
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-brique">
                      <AlertTriangle className="size-4" aria-hidden />
                      {reservations.length} réservations
                    </span>
                  )}
                  {reservations.map((x) => (
                    <span key={x.id} className="block w-full truncate text-sm">
                      <span className="font-medium">{x.nom}</span> <span className="text-muted">{x.personnes} · {x.heure}</span>
                    </span>
                  ))}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <PlacerFeuille r={enCours} tables={tables} duJour={duJour} onFermer={() => setAPlacer(null)} />
    </div>
  );
}
