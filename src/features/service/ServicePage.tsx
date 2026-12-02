import { useNavigate } from 'react-router';
import { ChefHat, ClipboardList, Users, Wine } from 'lucide-react';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { prix, statutCommande, totalCommande } from '@/data/rules';
import type { Commande } from '@/data/schemas';
import { Badge, Bouton, cn, EnTetePage, Squelette } from '@/design/ui';

/** Plan de salle : une tuile par table, son état d'un coup d'œil. */
export function ServicePage() {
  const navigate = useNavigate();
  const { data } = useData(async () => {
    const [tables, ouvertes] = await Promise.all([services.carte.tables(), services.commande.ouvertes()]);
    return { tables, ouvertes };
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
            <Bouton variante="secondaire" icone={<ClipboardList className="size-4" aria-hidden />} onClick={() => navigate('/service/recap')}>Récap</Bouton>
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
          const finie = statut === 'servie' || statut === 'annulee';
          return (
            <li key={t.id} className="animate-rise" style={{ animationDelay: `${i * 30}ms` }}>
              <button
                onClick={() => navigate(`/service/${t.id}`)}
                className={cn(
                  'flex min-h-32 w-full flex-col items-start gap-2 rounded-card border-l-4 p-4 text-left shadow-card ring-1 ring-inset transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-panel hover:ring-line-strong active:translate-y-0',
                  !c && 'border-l-line bg-surface ring-line',
                  statut === 'prete' && 'border-l-olive bg-olive-soft ring-olive/40',
                  finie && 'border-l-olive/50 bg-olive-soft/40 ring-olive/20',
                  c && statut !== 'prete' && !finie && 'border-l-orange bg-surface ring-orange/40',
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
                {c && statut === 'prete' && <Badge ton="conforme" className="animate-pulse-point">{aServir} à servir</Badge>}
                {c && finie && <Badge ton={statut === 'annulee' ? 'neutre' : 'conforme'}>{statut === 'annulee' ? 'Tout annulé' : 'Tout servi'} · à libérer</Badge>}
                {c && statut !== 'prete' && !finie && <Badge ton={statut === 'en-cours' ? 'marque' : 'afaire'}>{statut === 'en-cours' ? 'En préparation' : 'Commande en cours'}</Badge>}
                {c && total > 0 && <span className="tabular mt-auto text-sm text-muted">{prix(total)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
