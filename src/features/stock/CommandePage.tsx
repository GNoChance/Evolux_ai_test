import { useMemo, useState } from 'react';
import { Info, Minus, PackageCheck, Plus } from 'lucide-react';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { nombre, prix, suggererCommande, totalCommandeFournisseur } from '@/data/rules';
import { Bouton, Carte, EnTetePage, Squelette, TitreSection, Vide } from '@/design/ui';
import { SousOngletsStock } from './SousOnglets';

/** Brouillon de commande fournisseur. Aucun envoi : c'est une aide à la décision. */
export function CommandePage() {
  const { data: produits } = useData(() => services.stock.lister(), []);
  const [modifs, setModifs] = useState<Record<string, number>>({});
  const commandes = useMemo(() => (produits ? suggererCommande(produits) : []), [produits]);

  const quantiteDe = (id: string, suggeree: number) => modifs[id] ?? suggeree;
  const lignesDe = (c: (typeof commandes)[number]) => c.lignes.map((l) => ({ produit: l.produit, quantite: quantiteDe(l.produit.id, l.quantite) }));
  const totalGeneral = totalCommandeFournisseur(commandes.flatMap(lignesDe));
  const nbLignes = commandes.reduce((s, c) => s + c.lignes.length, 0);

  return (
    <div className="space-y-6">
      <EnTetePage surtitre={produits ? `${nbLignes} ${nbLignes > 1 ? 'produits' : 'produit'} · ${commandes.length} ${commandes.length > 1 ? 'fournisseurs' : 'fournisseur'} · estimé ${prix(totalGeneral)} HT` : 'Chargement…'} titre="Commande suggérée" />
      <SousOngletsStock />

      <div className="flex items-start gap-3 rounded-card bg-prune-soft px-4 py-3 text-prune">
        <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p className="text-sm">
          <span className="font-semibold">Brouillon à valider, rien n'est envoyé.</span> Les quantités ramènent chaque produit sous le seuil à deux fois son seuil. Ajuste-les, puis passe la commande chez ton fournisseur comme d'habitude.
        </p>
      </div>

      {!produits && <Squelette className="h-40" />}
      {produits && commandes.length === 0 && <Vide icone={<PackageCheck className="size-8" />} titre="Rien à commander" texte="Tous les produits sont au-dessus de leur seuil." />}

      {commandes.map((c) => (
        <section key={c.fournisseur} aria-label={c.fournisseur} className="space-y-3">
          <TitreSection apres={<span className="tabular text-sm text-muted">{prix(totalCommandeFournisseur(lignesDe(c)))} HT</span>}>{c.fournisseur}</TitreSection>
          <Carte className="divide-y divide-line">
            {c.lignes.map((l) => {
              const q = quantiteDe(l.produit.id, l.quantite);
              const pas = l.produit.unite === 'pièce' ? 1 : 0.5;
              const changer = (d: number) => setModifs((m) => ({ ...m, [l.produit.id]: Math.max(0, Math.round((q + d) * 100) / 100) }));
              return (
                <div key={l.produit.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.produit.nom}</p>
                    <p className="text-sm text-muted">En stock {nombre(l.produit.quantite)} / seuil {nombre(l.produit.seuil)} {l.produit.unite} · {prix(l.produit.prixAchat)}/{l.produit.unite}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Bouton variante="secondaire" taille="s" carre aria-label={`Retirer ${pas} ${l.produit.nom}`} onClick={() => changer(-pas)}><Minus className="size-4" /></Bouton>
                    <span className="tabular w-16 text-center font-semibold" aria-label={`Quantité de ${l.produit.nom}`}>{nombre(q)} {l.produit.unite}</span>
                    <Bouton variante="secondaire" taille="s" carre aria-label={`Ajouter ${pas} ${l.produit.nom}`} onClick={() => changer(pas)}><Plus className="size-4" /></Bouton>
                  </div>
                  <p className="tabular hidden w-20 shrink-0 text-right text-sm text-muted sm:block">{prix(q * l.produit.prixAchat)}</p>
                </div>
              );
            })}
          </Carte>
        </section>
      ))}
    </div>
  );
}
