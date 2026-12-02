/**
 * Choisir la ou les tables d'une réservation (comme le logiciel Evolux-AI) : tables libres sur toute la durée,
 * une ou plusieurs ; « Convient » sur celles qui suffisent seules ; la somme des places doit couvrir le groupe.
 */
import { useEffect, useState } from 'react';
import { Check, Users } from 'lucide-react';
import { capacite, DUREE_TABLE_MIN, tablesLibresPour } from '@/data/plan';
import type { Reservation, TableSalle } from '@/data/schemas';
import { services } from '@/data/services';
import { Feuille } from '@/design/Feuille';
import { Bouton, cn } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';

export function PlacerFeuille({ r, tables, duJour, onFermer }: { r: Reservation | null; tables: TableSalle[]; duJour: Reservation[]; onFermer: () => void }) {
  const { notifier } = useRetours();
  const [choix, setChoix] = useState<string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  // Repart des tables enregistrées à l'ouverture ou si elles changent vraiment (pas à chaque relecture).
  const enregistrees = r?.tableIds?.join(',') ?? '';
  useEffect(() => setChoix(enregistrees ? enregistrees.split(',') : []), [r?.id, enregistrees]);

  const libres = r ? tablesLibresPour(r, tables, duJour) : [];
  // Ses propres tables restent dans la liste (on peut les garder ou en ajouter).
  const proposees = r ? [...tables.filter((t) => r.tableIds?.includes(t.id) && !libres.includes(t)), ...libres] : [];
  const places = capacite(choix, tables);
  const assez = !!r && places >= r.personnes;
  const installerAussi = r?.statut === 'arrivee';
  const nom = (ids: string[]) => ids.map((id) => tables.find((t) => t.id === id)?.nom ?? id).join(' + ');

  const basculer = (id: string) => setChoix((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const valider = async (ids: string[]) => {
    if (!r) return;
    setEnvoi(true);
    try {
      await services.reservations.placer(r.id, ids);
      if (ids.length && installerAussi) await services.reservations.changerStatut(r.id, 'installee');
      notifier({
        type: 'valide',
        titre: ids.length ? `${installerAussi ? 'Installée' : 'Placée'} : ${nom(ids)}` : 'Retirée de ses tables',
        texte: `${r.nom}, ${r.personnes} pers. à ${r.heure}`,
      });
      onFermer();
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Placement impossible', texte: e instanceof Error ? e.message : String(e) });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Feuille
      ouverte={!!r}
      onFermer={onFermer}
      surtitre={r ? `${r.heure} · ${r.personnes} pers.` : ''}
      titre={r ? `${r.tableIds?.length ? 'Changer de table' : 'Placer'} : ${r.nom}` : ''}
      pied={
        r && (
          <div className="space-y-2">
            <p className={cn('text-sm font-medium', choix.length && !assez ? 'text-brique' : 'text-muted')} aria-live="polite">
              {!choix.length ? 'Touche une ou plusieurs tables.' : assez ? `${nom(choix)} : ${places} places.` : `Il manque des places : ${places} pour ${r.personnes} personnes.`}
            </p>
            <Bouton plein taille="l" disabled={!assez || envoi} onClick={() => void valider(choix)}>
              {installerAussi ? 'Placer et installer' : 'Placer sur ces tables'}
            </Bouton>
          </div>
        )
      }
    >
      {r && (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Tables libres de {r.heure} à {finOccupation(r.heure)} (1 h 45).
          </p>
          {proposees.length === 0 ? (
            <p className="rounded-field bg-orange-soft px-3 py-2.5 text-sm font-medium text-ambre">Aucune table libre à cette heure.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {proposees.map((t) => {
                const choisie = choix.includes(t.id);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => basculer(t.id)}
                      aria-pressed={choisie}
                      className={cn(
                        'flex min-h-14 w-full items-center justify-between gap-2 rounded-field px-4 text-left font-semibold ring-1 ring-inset transition-colors',
                        choisie ? 'bg-prune text-white ring-prune' : 'bg-surface ring-line-strong hover:bg-creme',
                      )}
                    >
                      <span className="flex flex-col">
                        <span className="flex items-center gap-1.5">
                          {choisie && <Check className="size-4" aria-hidden />}
                          {t.nom}
                        </span>
                        {!choisie && t.places >= r.personnes && <span className="text-xs font-medium text-olive">Convient</span>}
                      </span>
                      <span className={cn('inline-flex items-center gap-1 text-sm font-normal', choisie ? 'text-white/80' : 'text-muted')}>
                        <Users className="size-4" aria-hidden />
                        {t.places}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!!r.tableIds?.length && (
            <Bouton variante="fantome" taille="l" plein disabled={envoi} onClick={() => void valider([])}>
              Retirer de {nom(r.tableIds)}
            </Bouton>
          )}
        </div>
      )}
    </Feuille>
  );
}

function finOccupation(heure: string) {
  const [h, m] = heure.split(':').map(Number) as [number, number];
  const fin = h * 60 + m + DUREE_TABLE_MIN;
  return `${String(Math.floor(fin / 60) % 24).padStart(2, '0')}:${String(fin % 60).padStart(2, '0')}`;
}
