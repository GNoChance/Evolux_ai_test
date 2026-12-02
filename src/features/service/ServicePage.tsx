import { useNavigate } from 'react-router';
import { ChefHat, Users, Wine } from 'lucide-react';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { jourDe, prix, statutCommande, totalCommande } from '@/data/rules';
import { DUREE_TABLE_MIN } from '@/data/plan';
import type { Commande, Reservation } from '@/data/schemas';
import { Badge, Bouton, cn, EnTetePage, Squelette } from '@/design/ui';

/** Plan de salle : une tuile par table, son état d'un coup d'œil. */
export function ServicePage() {
  const navigate = useNavigate();
  const { data } = useData(async () => {
    const maintenant = new Date();
    const [tables, ouvertes, duJour] = await Promise.all([services.carte.tables(), services.commande.ouvertes(), services.reservations.duJour(jourDe(maintenant))]);
    return { tables, ouvertes, prochaines: prochainesReservations(duJour, maintenant) };
  }, []);

  const parTable = new Map<string, Commande>((data?.ouvertes ?? []).map((c) => [c.tableId, c]));
  const nbOccupees = parTable.size;
  const nbAServir = (data?.ouvertes ?? []).filter((c) => statutCommande(c.lignes) === 'prete').length;

  return (
    <div className="space-y-6">
      <EnTetePage
        titre="Service"
        surtitre={data ? `${nbOccupees} table${nbOccupees > 1 ? 's' : ''} en cours sur ${data.tables.length}${nbAServir ? ` · ${nbAServir} à servir` : ''}` : 'Chargement…'}
        actions={
          <>
            <Bouton variante="secondaire" icone={<Wine className="size-4" aria-hidden />} onClick={() => navigate('/bar')}>Écran bar</Bouton>
            <Bouton variante="secondaire" icone={<ChefHat className="size-4" aria-hidden />} onClick={() => navigate('/cuisine')}>Écran cuisine</Bouton>
          </>
        }
      />

      {!data && <div className="grid grid-cols-2 gap-3 desk:grid-cols-4">{[0, 1, 2, 3, 4, 5].map((i) => <Squelette key={i} className="h-32" />)}</div>}

      <ul className="grid grid-cols-2 gap-3 desk:grid-cols-4">
        {data?.tables.map((t, i) => {
          const c = parTable.get(t.id);
          const statut = c ? statutCommande(c.lignes) : null;
          const aServir = c?.lignes.filter((l) => l.statut === 'prete').length ?? 0;
          const total = c ? totalCommande(c.lignes) : 0;
          return (
            <li key={t.id} className="animate-rise" style={{ animationDelay: `${i * 30}ms` }}>
              <button
                onClick={() => navigate(`/service/${t.id}`)}
                className={cn(
                  'flex min-h-32 w-full flex-col items-start gap-2 rounded-card p-4 text-left shadow-card ring-1 ring-inset transition-shadow hover:ring-line-strong',
                  statut === 'prete' ? 'bg-olive-soft ring-olive/40' : c ? 'bg-surface ring-orange/40' : 'bg-surface ring-line',
                )}
              >
                <span className="flex w-full items-start justify-between gap-2">
                  <span className="text-lg font-semibold">{t.nom}</span>
                  <span className="inline-flex items-center gap-1 text-sm text-muted">
                    <Users className="size-4" aria-hidden />
                    {c ? c.couverts : t.places}
                  </span>
                </span>
                {!c && <Badge>Libre · {t.places} places</Badge>}
                {!c && data.prochaines.get(t.id) && (
                  <span className="text-sm text-prune">
                    Résa {data.prochaines.get(t.id)!.heure} · {data.prochaines.get(t.id)!.nom} {data.prochaines.get(t.id)!.personnes}
                  </span>
                )}
                {c && statut === 'prete' && <Badge ton="conforme">{aServir} à servir</Badge>}
                {c && statut !== 'prete' && <Badge ton="afaire">{statut === 'servie' ? 'Tout servi' : statut === 'vide' || statut === 'brouillon' ? 'Commande en cours' : 'En préparation'}</Badge>}
                {c && total > 0 && <span className="tabular mt-auto text-sm text-muted">{prix(total)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Pour chaque table, la prochaine réservation confirmée du jour qui la tient encore ou va la tenir. */
function prochainesReservations(duJour: Reservation[], maintenant: Date): Map<string, Reservation> {
  const minutes = maintenant.getHours() * 60 + maintenant.getMinutes();
  const enMinutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const res = new Map<string, Reservation>();
  for (const r of [...duJour].sort((a, b) => a.heure.localeCompare(b.heure))) {
    if (r.statut !== 'confirmee' && r.statut !== 'arrivee') continue;
    if (enMinutes(r.heure) + DUREE_TABLE_MIN <= minutes) continue;
    for (const t of r.tableIds ?? []) if (!res.has(t)) res.set(t, r);
  }
  return res;
}
