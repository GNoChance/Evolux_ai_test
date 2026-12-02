import { useMemo } from 'react';
import { CircleCheck } from 'lucide-react';
import { services } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { ajouterJours, jourDe, nombre, prix, syntheseDesPertes } from '@/data/rules';
import { CATEGORIES_PERTE } from '@/data/schemas';
import { Carte, EnTetePage, Progression, Squelette, Vide } from '@/design/ui';
import { SousOngletsStock } from './SousOnglets';

const JOURS = 7;

/** Pertes des 7 derniers jours par motif : casse, DLC, repas du personnel, offert, annulations après préparation. */
export function PertesPage() {
  const auj = jourDe(useMaintenant());
  const debut = ajouterJours(auj, -(JOURS - 1));
  const { data } = useData(async () => ({ mouvements: await services.stock.mouvementsPeriode(debut, auj), produits: await services.stock.lister() }), [debut, auj]);
  const synthese = useMemo(() => (data ? syntheseDesPertes(data.mouvements, data.produits, debut, auj) : null), [data, debut, auj]);
  const max = Math.max(1, ...(synthese?.lignes.map((l) => l.euros) ?? []), synthese?.ecart.euros ?? 0);
  const ecart = synthese?.ecart;
  const aucune = !!synthese && synthese.lignes.length === 0 && ecart?.nb === 0;

  return (
    <div className="space-y-6">
      <EnTetePage surtitre={synthese ? `${JOURS} derniers jours · ${prix(synthese.total)} HT perdus` : 'Chargement…'} titre="Pertes" />
      <SousOngletsStock />

      {!synthese && <Squelette className="h-40" />}
      {aucune && <Vide icone={<CircleCheck className="size-8" />} titre="Aucune perte" texte={`Rien de déclaré sur les ${JOURS} derniers jours.`} />}

      {synthese && synthese.lignes.length > 0 && (
        <Carte className="divide-y divide-line">
          {synthese.lignes.map((l) => (
            <div key={l.categorie} className="space-y-2 px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-medium">{CATEGORIES_PERTE[l.categorie]}</p>
                <p className="tabular font-semibold">{prix(l.euros)} HT</p>
              </div>
              <Progression valeur={l.euros / max} ton="brique" label={`Part de ${CATEGORIES_PERTE[l.categorie]}`} />
              <p className="text-sm text-muted">
                {l.nb} {l.nb > 1 ? 'mouvements' : 'mouvement'} · {Object.entries(l.quantites).map(([u, q]) => `${nombre(q)} ${u}`).join(' + ')}
              </p>
            </div>
          ))}
        </Carte>
      )}

      {ecart && ecart.nb > 0 && (
        <Carte className="space-y-2 px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium">Écart d'inventaire (non expliqué)</p>
            <p className="tabular font-semibold">{prix(ecart.euros)} HT</p>
          </div>
          <Progression valeur={ecart.euros / max} ton="brique" label="Part de l'écart d'inventaire" />
          <p className="text-sm text-muted">
            {ecart.nb} {ecart.nb > 1 ? 'comptages' : 'comptage'} sous le stock théorique · {Object.entries(ecart.quantites).map(([u, q]) => `${nombre(q)} ${u}`).join(' + ')}. Distinct des pertes déclarées, hors du total ci-dessus.
          </p>
        </Carte>
      )}

      <Carte className="p-4 text-sm text-muted">
        Valeur calculée au prix d'achat du moment. Les annulations après préparation comptent : le plat était déjà lancé, les ingrédients sont perdus.
      </Carte>
    </div>
  );
}
