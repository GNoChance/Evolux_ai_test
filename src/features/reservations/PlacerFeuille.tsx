/** Choisir la table d'une réservation : seulement les tables libres et assez grandes, les plus petites d'abord. */
import { Users } from 'lucide-react';
import { DUREE_TABLE_MIN, tablesPour } from '@/data/plan';
import type { Reservation, TableSalle } from '@/data/schemas';
import { services } from '@/data/services';
import { Feuille } from '@/design/Feuille';
import { Bouton, cn } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';

export function PlacerFeuille({ r, tables, duJour, onFermer }: { r: Reservation | null; tables: TableSalle[]; duJour: Reservation[]; onFermer: () => void }) {
  const { notifier } = useRetours();
  const proposees = r ? tablesPour(r, tables, duJour) : [];
  const actuelle = r?.tableId ? tables.find((t) => t.id === r.tableId) : undefined;

  const placer = async (tableId: string | null) => {
    if (!r) return;
    try {
      await services.reservations.placer(r.id, tableId);
      const t = tables.find((x) => x.id === tableId);
      notifier({ type: 'valide', titre: t ? `Placée à la ${t.nom}` : 'Retirée de sa table', texte: `${r.nom}, ${r.personnes} pers. à ${r.heure}` });
      onFermer();
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Placement impossible', texte: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <Feuille ouverte={!!r} onFermer={onFermer} surtitre={r ? `${r.heure} · ${r.personnes} pers.` : ''} titre={r ? `Placer ${r.nom}` : ''}>
      {r && (
        <div className="space-y-4">
          <p className="text-sm text-muted">Tables libres de {r.heure} à {finOccupation(r.heure)} (1 h 45) et d'au moins {r.personnes} places.</p>
          {proposees.length === 0 ? (
            <p className="rounded-field bg-orange-soft px-3 py-2.5 text-sm font-medium text-ambre">Aucune table libre assez grande à cette heure.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {proposees.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => void placer(t.id)}
                    aria-pressed={t.id === r.tableId}
                    className={cn(
                      'flex min-h-14 w-full items-center justify-between gap-2 rounded-field px-4 text-left font-semibold ring-1 ring-inset transition-colors',
                      t.id === r.tableId ? 'bg-prune-soft text-prune ring-prune/40' : 'bg-surface ring-line-strong hover:bg-creme',
                    )}
                  >
                    {t.nom}
                    <span className="inline-flex items-center gap-1 text-sm font-normal text-muted">
                      <Users className="size-4" aria-hidden />
                      {t.places}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {actuelle && (
            <Bouton variante="fantome" taille="l" plein onClick={() => void placer(null)}>
              Retirer de la {actuelle.nom}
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
