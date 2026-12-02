/** « Passage » : un client sans réservation, installé tout de suite sur une table libre (comme le logiciel Evolux-AI). */
import { useEffect, useId, useState } from 'react';
import { Users } from 'lucide-react';
import { tablesLibresPour } from '@/data/plan';
import { serviceEnCours } from '@/data/reservations';
import { jourDe } from '@/data/rules';
import type { Reservation, TableSalle } from '@/data/schemas';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { Feuille } from '@/design/Feuille';
import { Bouton, cn } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';
import { champ, ChampPersonnes } from './champs';

const heureDe = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function PassageFeuille({ ouverte, onFermer, tables }: { ouverte: boolean; onFermer: () => void; tables: TableSalle[] }) {
  const id = useId();
  const { notifier } = useRetours();
  const [personnes, setPersonnes] = useState(2);
  const [nom, setNom] = useState('');
  const [table, setTable] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const maintenant = new Date();
  const heure = heureDe(maintenant);
  const service = serviceEnCours(maintenant);
  const { data: duJour } = useData(() => services.reservations.duJour(jourDe(new Date())), [ouverte]);

  useEffect(() => {
    if (!ouverte) return;
    setPersonnes(2);
    setNom('');
    setTable(null);
  }, [ouverte]);

  // Le passage occupe sa table 1 h 45 à partir du créneau en cours, comme une réservation.
  const fictive: Reservation = { id: 'passage', jour: jourDe(maintenant), heure, service: service ?? 'soir', personnes, nom: '', telephone: '', statut: 'installee', origine: 'passage', creeeLe: '' };
  const libres = service && duJour ? tablesLibresPour(fictive, tables, duJour).filter((t) => t.places >= personnes) : [];
  const choisie = libres.some((t) => t.id === table) ? table : null;

  const installer = async () => {
    if (!choisie) return;
    setEnvoi(true);
    try {
      const r = await services.reservations.passage({ personnes, nom, tableId: choisie });
      notifier({ type: 'valide', titre: 'Passage installé', texte: `${r.nom}, ${r.personnes} pers. · ${tables.find((t) => t.id === choisie)?.nom}` });
      onFermer();
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Passage impossible', texte: e instanceof Error ? e.message : String(e) });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Feuille
      ouverte={ouverte}
      onFermer={onFermer}
      surtitre={service ? `Maintenant · ${service === 'midi' ? 'midi' : 'soir'}` : 'Maintenant'}
      titre="Passage"
      pied={
        <Bouton plein taille="l" disabled={!service || !choisie || envoi} onClick={() => void installer()}>
          {envoi ? 'Installation…' : 'Installer le passage'}
        </Bouton>
      }
    >
      {!service ? (
        <p className="rounded-field bg-orange-soft px-3 py-2.5 text-sm font-medium text-ambre">Aucun service en cours : un passage s'installe pendant le midi ou le soir.</p>
      ) : (
        <div className="space-y-5 pt-1">
          <ChampPersonnes valeur={personnes} onChange={setPersonnes} min={1} max={30} />
          <div className="space-y-1.5">
            <label htmlFor={`${id}-nom`} className="block text-[0.8125rem] font-semibold text-muted">
              Nom <span className="font-normal">(facultatif)</span>
            </label>
            <input id={`${id}-nom`} value={nom} maxLength={80} onChange={(e) => setNom(e.target.value)} className={champ} />
          </div>
          <div className="space-y-1.5">
            <p className="block text-[0.8125rem] font-semibold text-muted">Table</p>
            {!duJour ? null : libres.length === 0 ? (
              <p className="rounded-field bg-orange-soft px-3 py-2.5 text-sm font-medium text-ambre">Aucune table libre de {personnes} places ou plus en ce moment.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2">
                {libres.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      aria-pressed={t.id === choisie}
                      onClick={() => setTable(t.id)}
                      className={cn(
                        'flex min-h-14 w-full items-center justify-between gap-2 rounded-field px-4 font-semibold ring-1 ring-inset transition-colors',
                        t.id === choisie ? 'bg-prune text-white ring-prune' : 'bg-surface ring-line-strong hover:bg-creme',
                      )}
                    >
                      {t.nom}
                      <span className={cn('inline-flex items-center gap-1 text-sm font-normal', t.id === choisie ? 'text-white/80' : 'text-muted')}>
                        <Users className="size-4" aria-hidden />
                        {t.places}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Feuille>
  );
}
