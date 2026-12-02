import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ClipboardList, History, Minus, PackageSearch, Plus, Search, Trash2 } from 'lucide-react';
import { services } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { alertesStock, euros, fraicheurComptage, jourDe, joursAvantDlc, niveauStock, nombre, prix, remplissage, type AlertesStock } from '@/data/rules';
import { ZONES, type Produit, type Zone } from '@/data/schemas';
import { Badge, Bouton, cn, EnTetePage, Progression, Segmente, Squelette, TitreSection, Vide } from '@/design/ui';
import { Feuille } from '@/design/Feuille';
import { useRetours } from '@/pwa/Ticket';
import { SousOngletsStock } from './SousOnglets';
import { CompterFeuille, HistoriqueFeuille, PerteFeuille } from './FeuillesStock';

type Filtre = 'tout' | 'alerte' | Zone;

export function StockPage() {
  const maintenant = useMaintenant();
  const auj = jourDe(maintenant);
  const { data: produits } = useData(() => services.stock.lister(), []);
  const [filtre, setFiltre] = useState<Filtre>('tout');
  const [recherche, setRecherche] = useState('');
  const [edite, setEdite] = useState<Produit | null>(null);
  const [compte, setCompte] = useState<Produit | null>(null);
  const [perte, setPerte] = useState<Produit | null>(null);
  const [historique, setHistorique] = useState<Produit | null>(null);

  const alertes = produits?.filter((p) => niveauStock(p) !== 'ok') ?? [];
  const synthese = useMemo(() => (produits ? alertesStock(produits, maintenant) : null), [produits, maintenant]);
  const valeurStock = produits?.reduce((s, p) => s + p.quantite * p.prixAchat, 0) ?? 0;

  const visibles = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase('fr');
    return (produits ?? []).filter((p) => {
      if (q && !p.nom.toLocaleLowerCase('fr').includes(q)) return false;
      if (filtre === 'tout') return true;
      if (filtre === 'alerte') return niveauStock(p) !== 'ok';
      return p.zone === filtre;
    });
  }, [produits, filtre, recherche]);

  const groupes = (Object.keys(ZONES) as Zone[])
    .map((z) => ({ zone: z, items: visibles.filter((p) => p.zone === z) }))
    .filter((g) => g.items.length);

  return (
    <div className="space-y-6">
      <EnTetePage
        surtitre={produits ? `${produits.length} produits · valeur ${euros(valeurStock)}` : 'Chargement…'}
        titre="Stock"
      />

      <SousOngletsStock />

      {synthese && <BandeauAlertes synthese={synthese} onVoirBas={() => setFiltre('alerte')} />}

      <div className="flex flex-col gap-3 desk:flex-row desk:items-center">
        <label className="flex h-11 w-full items-center gap-3 rounded-field bg-surface px-3 shadow-card ring-1 ring-inset ring-line-strong focus-within:ring-2 focus-within:ring-prune desk:flex-1">
          <Search className="size-5 text-muted" aria-hidden />
          <span className="sr-only">Chercher un produit</span>
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un produit" className="h-full flex-1 bg-transparent outline-none placeholder:text-muted" type="search" />
        </label>
        <Segmente<Filtre>
          label="Filtrer le stock"
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { valeur: 'tout', label: 'Tout', compte: produits?.length },
            { valeur: 'alerte', label: 'À commander', compte: alertes.length },
            ...(Object.entries(ZONES) as Array<[Zone, string]>).map(([valeur, label]) => ({ valeur, label })),
          ]}
        />
      </div>

      {!produits && <div className="grid gap-3 desk:grid-cols-2">{[0, 1, 2, 3].map((i) => <Squelette key={i} className="h-24" />)}</div>}
      {produits && groupes.length === 0 && (
        <Vide icone={<PackageSearch className="size-8" />} titre="Aucun produit" texte={recherche ? `Rien ne correspond à « ${recherche} ».` : 'Aucun produit dans ce filtre.'} />
      )}

      {groupes.map((g) => (
        <section key={g.zone} aria-labelledby={`z-${g.zone}`} className="space-y-3">
          <TitreSection id={`z-${g.zone}`} apres={<span className="text-sm text-muted">{g.items.length}</span>}>
            {ZONES[g.zone]}
          </TitreSection>
          <ul className="grid gap-3 desk:grid-cols-2">
            {g.items.map((p, i) => (
              <li key={p.id} className="animate-rise" style={{ animationDelay: `${i * 30}ms` }}>
                <CarteProduit p={p} auj={auj} maintenant={maintenant} onClick={() => setEdite(p)} onCompter={() => setCompte(p)} onPerte={() => setPerte(p)} onHistorique={() => setHistorique(p)} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <AjusterStock produit={edite} onFermer={() => setEdite(null)} />
      <CompterFeuille key={`c-${compte?.id ?? ''}`} produit={compte} onFermer={() => setCompte(null)} />
      <PerteFeuille key={`p-${perte?.id ?? ''}`} produit={perte} onFermer={() => setPerte(null)} />
      <HistoriqueFeuille produit={historique} onFermer={() => setHistorique(null)} />
    </div>
  );
}

function CarteProduit({ p, auj, maintenant, onClick, onCompter, onPerte, onHistorique }: { p: Produit; auj: string; maintenant: Date; onClick: () => void; onCompter: () => void; onPerte: () => void; onHistorique: () => void }) {
  const niveau = niveauStock(p);
  const dlc = joursAvantDlc(p, auj);
  const fraicheur = fraicheurComptage(p, maintenant);
  return (
    <div className="flex w-full flex-col rounded-card bg-surface shadow-card ring-1 ring-inset ring-line transition-shadow hover:ring-line-strong">
      <button onClick={onClick} className="flex w-full flex-col gap-3 rounded-t-card p-4 text-left">
        <div className="flex w-full items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{p.nom}</p>
            <p className="text-sm text-muted">
              Seuil {nombre(p.seuil)} {p.unite} · {prix(p.prixAchat)}/{p.unite}
            </p>
          </div>
          <p className="shrink-0 text-right">
            <span className={cn('tabular text-2xl font-semibold', niveau !== 'ok' && 'text-brique')}>{nombre(p.quantite)}</span>
            <span className="ml-1 text-sm text-muted">{p.unite}</span>
          </p>
        </div>
        <Progression valeur={remplissage(p)} ton={niveau === 'ok' ? 'olive' : 'brique'} label={`Niveau de ${p.nom}`} />
        <div className="flex flex-wrap gap-2">
          {niveau === 'rupture' && <Badge ton="alerte">Rupture</Badge>}
          {niveau === 'bas' && <Badge ton="alerte">À commander</Badge>}
          {dlc !== null && dlc <= 2 && <Badge ton="afaire">{dlc < 0 ? 'DLC dépassée' : dlc === 0 ? 'DLC aujourd\'hui' : dlc === 1 ? 'DLC demain' : `DLC dans ${dlc} j`}</Badge>}
          {niveau === 'ok' && (dlc === null || dlc > 2) && <Badge ton="conforme">OK</Badge>}
          <Badge ton={fraicheur.ancien ? 'afaire' : 'neutre'}>{fraicheur.libelle}</Badge>
        </div>
      </button>
      <div className="flex gap-1 border-t border-line px-2 py-1.5">
        <Bouton variante="fantome" taille="s" icone={<ClipboardList className="size-4" />} onClick={onCompter}>Compter</Bouton>
        <Bouton variante="fantome" taille="s" icone={<Trash2 className="size-4" />} onClick={onPerte}>Perte</Bouton>
        <Bouton variante="fantome" taille="s" className="ml-auto" icone={<History className="size-4" />} onClick={onHistorique}>Historique</Bouton>
      </div>
    </div>
  );
}

/** Alertes calculées à la volée : sous le seuil, à écouler en priorité, comptages à refaire. */
function BandeauAlertes({ synthese, onVoirBas }: { synthese: AlertesStock; onVoirBas: () => void }) {
  const { sousSeuil, aEcouler, comptageAncien } = synthese;
  const libelleDlc = (j: number) => (j < 0 ? 'dépassée' : j === 0 ? "aujourd'hui" : j === 1 ? 'demain' : `dans ${j} j`);
  return (
    <div className="space-y-2">
      {sousSeuil.length > 0 && (
        <div className="flex min-h-12 w-full animate-rise items-center gap-3 rounded-card bg-orange-soft px-4 py-3 text-ambre ring-1 ring-inset ring-orange/30">
          <AlertTriangle className="size-5 shrink-0" aria-hidden />
          <button onClick={onVoirBas} className="min-w-0 flex-1 text-left">
            <span className="block font-semibold">{sousSeuil.length} {sousSeuil.length > 1 ? 'produits sous le seuil' : 'produit sous le seuil'}</span>
            <span className="block truncate text-sm opacity-80">{sousSeuil.map((p) => p.nom).join(' · ')}</span>
          </button>
          <Link to="/stock/commande" className="shrink-0 text-sm font-semibold underline underline-offset-[3px]">Commande suggérée</Link>
        </div>
      )}
      {aEcouler.length > 0 && (
        <div className="flex min-h-12 w-full animate-rise items-center gap-3 rounded-card bg-orange-soft px-4 py-3 text-ambre ring-1 ring-inset ring-orange/30">
          <AlertTriangle className="size-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">À écouler en priorité</span>
            <span className="block text-sm opacity-80">{aEcouler.map((x) => `${x.produit.nom} (DLC ${libelleDlc(x.jours)})`).join(' · ')}</span>
          </span>
        </div>
      )}
      {comptageAncien.length > 0 && (
        <div className="flex min-h-12 w-full animate-rise items-center gap-3 rounded-card bg-surface px-4 py-3 text-muted ring-1 ring-inset ring-line">
          <ClipboardList className="size-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-craie">{comptageAncien.length} {comptageAncien.length > 1 ? 'produits à recompter' : 'produit à recompter'}</span>
            <span className="block truncate text-sm">Jamais comptés ou comptés il y a plus de 7 j : {comptageAncien.slice(0, 4).map((x) => x.produit.nom).join(' · ')}{comptageAncien.length > 4 ? '…' : ''}</span>
          </span>
        </div>
      )}
    </div>
  );
}

function AjusterStock({ produit, onFermer }: { produit: Produit | null; onFermer: () => void }) {
  const [valeur, setValeur] = useState<string>('');
  const [cle, setCle] = useState<string | null>(null);
  const { notifier } = useRetours();
  if (produit && cle !== produit.id) {
    setCle(produit.id);
    setValeur(String(produit.quantite).replace('.', ','));
  }
  if (!produit && cle !== null) setCle(null);

  const pas = produit?.unite === 'pièce' ? 1 : 0.5;
  const n = Number(valeur.replace(',', '.'));
  const valide = valeur !== '' && Number.isFinite(n) && n >= 0;
  const changer = (d: number) => setValeur(String(Math.max(0, Math.round(((valide ? n : 0) + d) * 100) / 100)).replace('.', ','));

  const enregistrer = async () => {
    if (!produit || !valide) return;
    await services.stock.ajuster(produit.id, n);
    notifier({ type: 'valide', titre: 'Stock mis à jour', texte: `${produit.nom} : ${nombre(n)} ${produit.unite}` });
    onFermer();
  };

  return (
    <Feuille
      ouverte={!!produit}
      onFermer={onFermer}
      surtitre={produit ? ZONES[produit.zone] : ''}
      titre={produit?.nom ?? ''}
      pied={
        <Bouton plein taille="l" onClick={enregistrer} disabled={!valide}>
          Enregistrer
        </Bouton>
      }
    >
      {produit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void enregistrer();
          }}
          className="space-y-4 pt-2"
        >
          <label htmlFor="qte" className="block text-[0.8125rem] font-semibold text-muted">Quantité en stock ({produit.unite})</label>
          <div className="flex items-center gap-3">
            <Bouton variante="secondaire" taille="l" aria-label={`Retirer ${pas}`} onClick={() => changer(-pas)} carre>
              <Minus className="size-6" />
            </Bouton>
            <input
              id="qte"
              inputMode="decimal"
              value={valeur}
              onChange={(e) => setValeur(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="tabular h-14 min-w-0 flex-1 rounded-field bg-surface text-center text-[1.75rem] font-semibold ring-1 ring-inset ring-line-strong outline-none focus:ring-2 focus:ring-prune"
            />
            <Bouton variante="secondaire" taille="l" aria-label={`Ajouter ${pas}`} onClick={() => changer(pas)} carre>
              <Plus className="size-6" />
            </Bouton>
          </div>
          <p className={cn('text-sm', valide && n < produit.seuil ? 'text-brique' : 'text-muted')}>
            {valide && n < produit.seuil ? `Sous le seuil de ${nombre(produit.seuil)} ${produit.unite} : pense à commander.` : `Seuil d'alerte : ${nombre(produit.seuil)} ${produit.unite}.`}
          </p>
        </form>
      )}
    </Feuille>
  );
}
