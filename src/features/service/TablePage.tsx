import { useState, type CSSProperties } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ArrowLeft, Check, CheckCheck, Lightbulb, Minus, Plus, Send, Trash2, Utensils } from 'lucide-react';
import { services, type NouvelleLigne } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { disponibilite, heureDe, libelleEnvoi, ORDRE_VAGUES, prix, rangVague, statutCommande, suggestionVente, totalCommande, trierCategories, vaguesPremierEnvoi } from '@/data/rules';
import { VAGUES, type Article, type Commande, type LigneCommande, type Produit, type Vague } from '@/data/schemas';
import { Badge, Bouton, Carte, cn, EnTetePage, Segmente, Squelette, TitreSection, Vide } from '@/design/ui';
import { Feuille } from '@/design/Feuille';
import { useRetours } from '@/pwa/Ticket';
import { BadgeAllergie } from './BadgeAllergie';
import { FLASH_STATUT, LIBELLE_STATUT, LISERE_STATUT, TON_STATUT } from './libelles';

type Onglet = 'carte' | 'panier' | 'suivi';
const LIBELLE_ENVOI: Record<Vague, string> = { boisson: 'Envoyer les boissons', entree: 'Envoyer les entrées', plat: 'Lancer les plats', dessert: 'Lancer les desserts' };
const MOTIFS = ['Erreur de saisie', 'Le client a changé d\'avis', 'Produit épuisé', 'Délai trop long'];

/** Une table : carte, panier, suivi. */
export function TablePage() {
  const { tableId = '' } = useParams();
  const navigate = useNavigate();
  const { notifier } = useRetours();
  const maintenant = useMaintenant();
  const [onglet, setOnglet] = useState<Onglet>('carte');
  const [categorie, setCategorie] = useState<string | null>(null);
  const [fiche, setFiche] = useState<Article | null>(null);
  const [aAnnuler, setAAnnuler] = useState<LigneCommande | null>(null);
  const [couverts, setCouverts] = useState(2);

  const { data } = useData(async () => {
    const [tables, articles, produits, commande] = await Promise.all([
      services.carte.tables(),
      services.carte.articles(),
      services.stock.lister(),
      services.commande.deTable(tableId),
    ]);
    return { table: tables.find((t) => t.id === tableId), articles, produits, commande };
  }, [tableId]);

  /** Exécute une action et remonte l'erreur métier sans casser l'écran. */
  const agir = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Action impossible', texte: e instanceof Error ? e.message : String(e) });
    }
  };

  if (!data) return <Squelette className="h-64" />;
  if (!data.table) {
    return <Vide icone={<Utensils className="size-8" />} titre="Table introuvable" texte="Cette table n'existe pas dans le plan de salle." />;
  }
  const { table, articles, produits, commande } = data;
  const lignes = commande?.lignes ?? [];
  const brouillons = lignes.filter((l) => l.statut === 'brouillon');
  const suivies = lignes.filter((l) => l.statut !== 'brouillon').sort((a, b) => rangVague(a.vague) - rangVague(b.vague));
  const categories = trierCategories([...new Set(articles.map((a) => a.categorie))]);
  const categorieActive = categorie ?? categories[0] ?? '';
  const statut = statutCommande(lignes);

  return (
    <div className="space-y-5">
      <EnTetePage
        titre={table.nom}
        surtitre={commande ? `${commande.couverts} couvert${commande.couverts > 1 ? 's' : ''} · ouverte à ${heureDe(commande.ouverteA)}${statut === 'prete' ? ' · à servir' : ''}` : `${table.places} places`}
        actions={<Bouton variante="secondaire" icone={<ArrowLeft className="size-4" aria-hidden />} onClick={() => navigate('/service')}>Plan de salle</Bouton>}
      />

      {commande && (
        <>
          <Segmente<Onglet>
            label="Étapes de la commande"
            valeur={onglet}
            onChange={setOnglet}
            options={[
              { valeur: 'carte', label: 'Carte' },
              { valeur: 'panier', label: 'Panier', compte: brouillons.length },
              { valeur: 'suivi', label: 'Suivi', compte: suivies.filter((l) => l.statut !== 'annulee' && l.statut !== 'servie').length },
            ]}
          />

          {onglet === 'carte' && (
            <section className="space-y-4" aria-label="Carte">
              <Segmente label="Catégories" valeur={categorieActive} onChange={setCategorie} options={categories.map((c) => ({ valeur: c, label: c }))} />
              <ul className="grid grid-cols-2 gap-3 desk:grid-cols-3">
                {articles.filter((a) => a.categorie === categorieActive).map((a) => (
                  <li key={a.id}>
                    <BoutonArticle article={a} produits={produits} onClick={() => setFiche(a)} />
                  </li>
                ))}
              </ul>
              {brouillons.length > 0 && (
                <Bouton plein taille="l" onClick={() => setOnglet('panier')} icone={<Send className="size-5" aria-hidden />}>
                  Voir le panier ({brouillons.length})
                </Bouton>
              )}
            </section>
          )}

          {onglet === 'panier' && (
            <Panier
              commande={commande}
              brouillons={brouillons}
              onAgir={agir}
              onVoirCarte={(v) => {
                const cat = articles.find((a) => a.categorie.toLocaleLowerCase('fr').startsWith(v === 'entree' ? 'entr' : v === 'dessert' ? 'dess' : v === 'boisson' ? 'bois' : 'plat'))?.categorie;
                if (cat) setCategorie(cat);
                setOnglet('carte');
              }}
              onEnvoyee={(n) => notifier({ type: 'valide', titre: 'Envoyé', texte: `${n} ligne${n > 1 ? 's' : ''} partie${n > 1 ? 's' : ''} au bar ou en cuisine.` })}
            />
          )}

          {onglet === 'suivi' && (
            <Suivi commande={commande} suivies={suivies} maintenant={maintenant} onAgir={agir} onAnnuler={setAAnnuler} onLiberee={() => navigate('/service')} />
          )}
        </>
      )}

      {/* Nouvelle commande : on demande d'abord le nombre de couverts. */}
      <Feuille
        ouverte={!commande}
        onFermer={() => navigate('/service')}
        surtitre={`${table.places} places`}
        titre={`${table.nom} : combien de couverts ?`}
        pied={<Bouton plein taille="l" onClick={() => agir(() => services.commande.ouvrir(tableId, couverts))}>Ouvrir la table</Bouton>}
      >
        <div className="flex items-center justify-center gap-4 py-4">
          <Bouton variante="secondaire" taille="l" carre aria-label="Un couvert de moins" disabled={couverts <= 1} onClick={() => setCouverts((n) => Math.max(1, n - 1))}><Minus className="size-6" /></Bouton>
          <span className="tabular w-16 text-center text-4xl font-semibold" aria-live="polite">{couverts}</span>
          <Bouton variante="secondaire" taille="l" carre aria-label="Un couvert de plus" onClick={() => setCouverts((n) => n + 1)}><Plus className="size-6" /></Bouton>
        </div>
      </Feuille>

      {fiche && commande && (
        <FicheArticle
          key={fiche.id}
          article={fiche}
          portions={disponibilite(fiche, produits).portions}
          onFermer={() => setFiche(null)}
          onAjouter={async (l) => {
            await agir(() => services.commande.ajouterLigne(commande.id, l));
            setFiche(null);
          }}
        />
      )}

      <FeuilleAnnulation
        ligne={aAnnuler}
        onFermer={() => setAAnnuler(null)}
        onConfirmer={async (motif) => {
          if (!aAnnuler || !commande) return;
          await agir(() => services.commande.annuler(commande.id, aAnnuler.id, motif));
          setAAnnuler(null);
        }}
      />
    </div>
  );
}

function BoutonArticle({ article, produits, onClick }: { article: Article; produits: Produit[]; onClick: () => void }) {
  const dispo = disponibilite(article, produits);
  const epuise = dispo.etat === 'epuise';
  return (
    <button
      onClick={onClick}
      disabled={epuise}
      className={cn(
        'flex min-h-28 w-full flex-col items-start gap-2 rounded-card bg-surface p-4 text-left shadow-card ring-1 ring-inset ring-line transition-shadow hover:ring-line-strong',
        epuise && 'cursor-not-allowed opacity-50 grayscale',
      )}
    >
      <span className="font-semibold leading-snug">{article.nom}</span>
      <span className="tabular mt-auto text-sm text-muted">{prix(article.prix)}</span>
      {epuise && <Badge ton="alerte">Épuisé</Badge>}
      {dispo.etat === 'peu' && <Badge ton="afaire">Plus que {dispo.portions}</Badge>}
    </button>
  );
}

function FicheArticle({ article, portions, onFermer, onAjouter }: { article: Article; portions: number; onFermer: () => void; onAjouter: (l: NouvelleLigne) => Promise<void> }) {
  const max = Math.min(portions, 20);
  const [quantite, setQuantite] = useState(1);
  const [option, setOption] = useState('');
  const [note, setNote] = useState('');
  const [allergie, setAllergie] = useState('');
  const pret = !article.options || option !== '';

  return (
    <Feuille
      ouverte
      onFermer={onFermer}
      surtitre={`${article.categorie} · ${prix(article.prix)}`}
      titre={article.nom}
      pied={
        <Bouton plein taille="l" disabled={!pret} onClick={() => onAjouter({ articleId: article.id, quantite, options: option || undefined, note, allergie })}>
          Ajouter {quantite > 1 ? `${quantite} · ` : '· '}{prix(article.prix * quantite)}
        </Bouton>
      }
    >
      <div className="space-y-5 pt-2">
        <div className="flex items-center justify-center gap-4">
          <Bouton variante="secondaire" taille="l" carre aria-label="Une portion de moins" disabled={quantite <= 1} onClick={() => setQuantite((n) => n - 1)}><Minus className="size-6" /></Bouton>
          <span className="tabular w-14 text-center text-4xl font-semibold" aria-live="polite">{quantite}</span>
          <Bouton variante="secondaire" taille="l" carre aria-label="Une portion de plus" disabled={quantite >= max} onClick={() => setQuantite((n) => n + 1)}><Plus className="size-6" /></Bouton>
        </div>
        {portions <= 3 && <p className="text-center text-sm text-ambre">Plus que {portions} en stock.</p>}

        {article.options && (
          <fieldset>
            <legend className="mb-2 text-[0.8125rem] font-semibold text-muted">{article.options.libelle}</legend>
            <div className="flex flex-wrap gap-2">
              {article.options.choix.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={option === c}
                  onClick={() => setOption(c)}
                  className={cn('h-11 rounded-field px-4 font-medium ring-1 ring-inset', option === c ? 'bg-prune text-white ring-prune' : 'bg-surface text-craie ring-line-strong hover:bg-creme')}
                >
                  {c}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div>
          <label htmlFor="note" className="mb-1 block text-[0.8125rem] font-semibold text-muted">Note pour la cuisine ou le bar</label>
          <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. sans oignon, sauce à part" className="h-11 w-full rounded-field bg-surface px-3 ring-1 ring-inset ring-line-strong outline-none placeholder:text-muted focus:ring-2 focus:ring-prune" />
        </div>
        <div>
          <label htmlFor="allergie" className="mb-1 block text-[0.8125rem] font-semibold text-brique">Allergie ou intolérance du client</label>
          <input id="allergie" value={allergie} onChange={(e) => setAllergie(e.target.value)} placeholder="Ex. arachides, gluten" className="h-11 w-full rounded-field bg-surface px-3 ring-1 ring-inset ring-brique/40 outline-none placeholder:text-muted focus:ring-2 focus:ring-brique" />
          {article.allergenes && article.allergenes.length > 0 && <p className="mt-1 text-sm text-muted">Contient : {article.allergenes.join(', ')}.</p>}
        </div>
      </div>
    </Feuille>
  );
}

function Panier({ commande, brouillons, onAgir, onVoirCarte, onEnvoyee }: {
  commande: Commande;
  brouillons: LigneCommande[];
  onAgir: (fn: () => Promise<unknown>) => Promise<void>;
  onVoirCarte: (v: Vague) => void;
  onEnvoyee: (n: number) => void;
}) {
  const suggestion = suggestionVente(commande.lignes);
  const groupes = ORDRE_VAGUES.map((v) => ({ vague: v, lignes: brouillons.filter((l) => l.vague === v) })).filter((g) => g.lignes.length > 0);
  const envoyer = (vague?: Vague | Vague[]) => onAgir(async () => onEnvoyee(await services.commande.envoyer(commande.id, vague)));
  // Premier envoi : boissons + première vague de plats ; les suivantes se lancent une à une.
  const premierEnvoi = vaguesPremierEnvoi(groupes.map((g) => g.vague));
  const nbPremierEnvoi = brouillons.filter((l) => premierEnvoi.includes(l.vague)).reduce((s, l) => s + l.quantite, 0);
  const reste = premierEnvoi.length < groupes.length;

  if (brouillons.length === 0) {
    return (
      <div className="space-y-4">
        <Vide icone={<Utensils className="size-8" />} titre="Panier vide" texte="Ajoute des articles depuis la carte, puis envoie les boissons et les entrées, et lance la suite quand la table est prête." />
        {suggestion && <Suggestion texte={suggestion.texte} onVoir={() => onVoirCarte(suggestion.vague)} />}
      </div>
    );
  }

  return (
    <section className="space-y-5" aria-label="Panier">
      {groupes.map((g) => (
        <div key={g.vague} className="space-y-2">
          <TitreSection apres={groupes.length > 1 && <Bouton taille="s" variante="secondaire" icone={<Send className="size-4" aria-hidden />} onClick={() => envoyer(g.vague)}>{LIBELLE_ENVOI[g.vague]}</Bouton>}>
            {VAGUES[g.vague]}
          </TitreSection>
          <ul className="space-y-2">
            {g.lignes.map((l) => (
              <li key={l.id}>
                <Carte className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{l.nom}</p>
                      {l.options && <p className="text-sm text-muted">{l.options}</p>}
                      {l.note && <p className="text-sm text-muted">Note : {l.note}</p>}
                      <p className="tabular mt-0.5 text-sm text-muted">{prix(l.prix * l.quantite)}</p>
                    </div>
                    <Bouton variante="fantome" carre aria-label={`Retirer ${l.nom}`} onClick={() => onAgir(() => services.commande.supprimerBrouillon(commande.id, l.id))}><Trash2 className="size-5" /></Bouton>
                  </div>
                  {l.allergie && <BadgeAllergie texte={l.allergie} />}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Bouton variante="secondaire" carre aria-label={`Une portion de moins de ${l.nom}`} disabled={l.quantite <= 1} onClick={() => onAgir(() => services.commande.modifierBrouillon(commande.id, l.id, { quantite: l.quantite - 1 }))}><Minus className="size-5" /></Bouton>
                      <span className="tabular w-8 text-center text-lg font-semibold">{l.quantite}</span>
                      <Bouton variante="secondaire" carre aria-label={`Une portion de plus de ${l.nom}`} onClick={() => onAgir(() => services.commande.modifierBrouillon(commande.id, l.id, { quantite: l.quantite + 1 }))}><Plus className="size-5" /></Bouton>
                    </div>
                    <label className="flex items-center gap-2 text-sm text-muted">
                      Vague
                      <select
                        value={l.vague}
                        onChange={(e) => onAgir(() => services.commande.modifierBrouillon(commande.id, l.id, { vague: e.target.value as Vague }))}
                        className="h-11 rounded-field bg-surface px-2 text-craie ring-1 ring-inset ring-line-strong"
                      >
                        {ORDRE_VAGUES.map((v) => <option key={v} value={v}>{VAGUES[v]}</option>)}
                      </select>
                    </label>
                  </div>
                </Carte>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {suggestion && <Suggestion texte={suggestion.texte} onVoir={() => onVoirCarte(suggestion.vague)} />}

      <Bouton plein taille="l" icone={<Send className="size-5" aria-hidden />} onClick={() => envoyer(premierEnvoi)}>
        {libelleEnvoi(premierEnvoi)} ({nbPremierEnvoi})
      </Bouton>
      {reste && (
        <p className="text-center">
          <button onClick={() => envoyer()} className="text-sm text-muted underline underline-offset-[3px]">Tout envoyer maintenant</button>
        </p>
      )}
    </section>
  );
}

/** Suggestion de vente : une ligne discrète, jamais bloquante. */
function Suggestion({ texte, onVoir }: { texte: string; onVoir: () => void }) {
  return (
    <p className="flex items-center gap-2 rounded-field bg-craie/5 px-3 py-2 text-sm text-muted">
      <Lightbulb className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">{texte}</span>
      <button onClick={onVoir} className="shrink-0 font-semibold text-prune underline underline-offset-[3px]">Voir la carte</button>
    </p>
  );
}

function Suivi({ commande, suivies, maintenant, onAgir, onAnnuler, onLiberee }: {
  commande: Commande;
  suivies: LigneCommande[];
  maintenant: Date;
  onAgir: (fn: () => Promise<unknown>) => Promise<void>;
  onAnnuler: (l: LigneCommande) => void;
  onLiberee: () => void;
}) {
  const total = totalCommande(commande.lignes);
  const rienEnCours = !commande.lignes.some((l) => ['brouillon', 'envoyee', 'en-preparation', 'prete'].includes(l.statut));
  const attente = (l: LigneCommande) => (l.envoyeeA ? Math.max(0, Math.floor((maintenant.getTime() - new Date(l.envoyeeA).getTime()) / 60_000)) : 0);
  const pretes = suivies.filter((l) => l.statut === 'prete').length;

  return (
    <section className="space-y-3" aria-label="Suivi de la table">
      {suivies.length === 0 && <Vide icone={<Utensils className="size-8" />} titre="Rien d'envoyé" texte="Les lignes envoyées apparaissent ici avec leur avancement." />}
      {pretes >= 2 && (
        <Bouton plein variante="valider" taille="l" icone={<CheckCheck className="size-5" aria-hidden />} onClick={() => onAgir(() => services.commande.servirTout(commande.id))}>
          Tout servir ({pretes})
        </Bouton>
      )}
      <ul className="space-y-2">
        {suivies.map((l) => (
          <li key={l.id}>
            <Carte key={l.statut} className={cn('animate-statut space-y-2 overflow-hidden border-l-4 p-4', LISERE_STATUT[l.statut], l.statut === 'prete' && 'ring-olive/50', l.statut === 'annulee' && 'opacity-70')} style={{ '--flash': FLASH_STATUT[l.statut] } as CSSProperties}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className={cn('font-semibold', l.statut === 'annulee' && 'line-through')}>{l.quantite} × {l.nom}</p>
                  {(l.options || l.note) && <p className="text-sm text-muted">{[l.options, l.note].filter(Boolean).join(' · ')}</p>}
                  <p className="text-sm text-muted">
                    {l.poste === 'bar' ? 'Bar' : 'Cuisine'}
                    {l.envoyeeA && ` · envoyée à ${heureDe(l.envoyeeA)}`}
                    {(l.statut === 'envoyee' || l.statut === 'en-preparation') && ` · ${attente(l)} min`}
                  </p>
                </div>
                <Badge ton={TON_STATUT[l.statut]}>{LIBELLE_STATUT[l.statut]}</Badge>
              </div>
              {l.allergie && <BadgeAllergie texte={l.allergie} />}
              {l.statut === 'annulee' && (
                <p className="text-sm text-brique">Motif : {l.motifAnnulation}{l.perte ? ' · perte, stock non réintégré' : ' · stock réintégré'}</p>
              )}
              {(l.statut === 'prete' || l.statut === 'envoyee' || l.statut === 'en-preparation') && (
                <div className="flex gap-2 pt-1">
                  {l.statut === 'prete' && <Bouton variante="valider" taille="l" className="flex-1" icone={<Check className="size-5" aria-hidden />} onClick={() => onAgir(() => services.commande.avancer(commande.id, l.id, 'servie'))}>Servi</Bouton>}
                  <Bouton variante="danger" taille="l" className={l.statut === 'prete' ? '' : 'flex-1'} onClick={() => onAnnuler(l)}>Annuler</Bouton>
                </div>
              )}
            </Carte>
          </li>
        ))}
      </ul>

      <div className="flex items-baseline justify-between px-1 pt-2">
        <span className="text-muted">Total des lignes envoyées</span>
        <span className="tabular text-xl font-semibold">{prix(total)}</span>
      </div>
      {rienEnCours && (
        <Bouton plein taille="l" variante="secondaire" onClick={() => onAgir(async () => { await services.commande.cloturer(commande.id); onLiberee(); })}>
          Libérer la table
        </Bouton>
      )}
    </section>
  );
}

function FeuilleAnnulation({ ligne, onFermer, onConfirmer }: { ligne: LigneCommande | null; onFermer: () => void; onConfirmer: (motif: string) => Promise<void> }) {
  const [motif, setMotif] = useState('');
  const lance = ligne && ligne.statut !== 'envoyee';
  const fermer = () => {
    setMotif('');
    onFermer();
  };
  return (
    <Feuille
      ouverte={!!ligne}
      onFermer={fermer}
      surtitre="Annulation"
      titre={ligne ? `${ligne.quantite} × ${ligne.nom}` : ''}
      pied={
        <Bouton plein taille="l" variante="danger" disabled={!motif.trim()} onClick={async () => { await onConfirmer(motif); setMotif(''); }}>
          Confirmer l'annulation
        </Bouton>
      }
    >
      <div className="space-y-4 pt-2">
        <p className={cn('rounded-field px-3 py-2 text-sm', lance ? 'bg-brique-soft text-brique' : 'bg-olive-soft text-olive')}>
          {lance ? 'La préparation est déjà lancée : le stock n\'est pas réintégré, la ligne est comptée en perte.' : 'La préparation n\'a pas commencé : les ingrédients reviennent en stock.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {MOTIFS.map((m) => (
            <button key={m} type="button" onClick={() => setMotif(m)} aria-pressed={motif === m} className={cn('h-11 rounded-field px-3 text-sm font-medium ring-1 ring-inset', motif === m ? 'bg-prune text-white ring-prune' : 'bg-surface ring-line-strong hover:bg-creme')}>{m}</button>
          ))}
        </div>
        <div>
          <label htmlFor="motif" className="mb-1 block text-[0.8125rem] font-semibold text-muted">Motif (obligatoire)</label>
          <input id="motif" value={motif} onChange={(e) => setMotif(e.target.value)} className="h-11 w-full rounded-field bg-surface px-3 ring-1 ring-inset ring-line-strong outline-none focus:ring-2 focus:ring-prune" />
        </div>
      </div>
    </Feuille>
  );
}
