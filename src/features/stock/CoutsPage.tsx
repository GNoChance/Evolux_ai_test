import { useMemo } from 'react';
import { ChefHat } from 'lucide-react';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { margePlat, prix, SEUIL_COUT_MATIERE, TVA_ALCOOL, TVA_RESTAURATION } from '@/data/rules';
import { Badge, Carte, EnTetePage, Ligne, Squelette, Vide } from '@/design/ui';
import { SousOngletsStock } from './SousOnglets';

const pct = (r: number) => `${Math.round(r * 100)} %`;

/** Coût matière et marge de chaque plat, calculés à partir des recettes et des prix d'achat. */
export function CoutsPage() {
  const { data } = useData(async () => ({ articles: await services.carte.articles(), produits: await services.stock.lister() }), []);

  const plats = useMemo(
    () => (data?.articles ?? []).map((a) => ({ a, m: margePlat(a, data!.produits) })).sort((x, y) => y.m.ratio - x.m.ratio),
    [data],
  );
  const nbAlertes = plats.filter((x) => x.m.alerte).length;

  return (
    <div className="space-y-6">
      <EnTetePage
        surtitre={data ? (nbAlertes > 0 ? `${nbAlertes} ${nbAlertes > 1 ? 'plats dépassent' : 'plat dépasse'} ${pct(SEUIL_COUT_MATIERE)} de coût matière` : `Tous les plats sont sous ${pct(SEUIL_COUT_MATIERE)}`) : 'Chargement…'}
        titre="Coût matière"
      />
      <SousOngletsStock />

      {!data && <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Squelette key={i} className="h-16" />)}</div>}
      {data && plats.length === 0 && <Vide icone={<ChefHat className="size-8" />} titre="Aucun plat" texte="La carte est vide." />}

      <ul className="grid gap-3 desk:grid-cols-2">
        {plats.map(({ a, m }, i) => (
          <li key={a.id} className="animate-rise" style={{ animationDelay: `${i * 25}ms` }}>
            <Ligne
              titre={a.nom}
              detail={`${a.categorie} · vendu ${prix(a.prix)} TTC (${prix(m.prixHT)} HT) · coût ${prix(m.cout)} · marge ${prix(m.marge)}`}
              apres={
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="tabular font-semibold">{pct(m.ratio)}</span>
                  {m.incomplet ? <Badge>Recette incomplète</Badge> : m.alerte ? <Badge ton="alerte">Au-dessus de {pct(SEUIL_COUT_MATIERE)}</Badge> : <Badge ton="conforme">OK</Badge>}
                </span>
              }
            />
          </li>
        ))}
      </ul>

      <Carte className="p-4 text-sm text-muted">
        Coût matière = somme des quantités de la recette × prix d'achat HT. Prix HT = prix TTC ÷ (1 + TVA) : {pct(TVA_RESTAURATION)} en restauration, {pct(TVA_ALCOOL)} pour les boissons alcoolisées. Ratio = coût matière ÷ prix HT ; alerte au-dessus de {pct(SEUIL_COUT_MATIERE)}.
      </Carte>
    </div>
  );
}
