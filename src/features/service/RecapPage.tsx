import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, ChefHat, ClipboardList, Euro, Timer, TriangleAlert, Users, Wine } from 'lucide-react';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { jourDe, prix, recapService } from '@/data/rules';
import type { PosteProduction } from '@/data/schemas';
import { Badge, Bouton, Carte, cn, EnTetePage, Progression, Squelette, TitreSection, Vide } from '@/design/ui';
import { RETARD_TICKET_MIN } from './libelles';

const POSTES: Record<PosteProduction, { titre: string; icone: ReactNode }> = {
  bar: { titre: 'Bar', icone: <Wine className="size-4" aria-hidden /> },
  cuisine: { titre: 'Cuisine', icone: <ChefHat className="size-4" aria-hidden /> },
};

/** Récap de fin de service : volumes, chiffre d'affaires, délais par poste, top des ventes et annulations du jour. */
export function RecapPage() {
  const navigate = useNavigate();
  const jour = jourDe(new Date());
  const { data: commandes } = useData(() => services.commande.duJour(jour), [jour]);
  const r = commandes ? recapService(commandes) : null;
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  return (
    <div className="space-y-6">
      <EnTetePage
        titre="Récap du service"
        surtitre={r ? `${date}${r.ouvertes ? ` · provisoire, ${r.ouvertes} table${r.ouvertes > 1 ? 's' : ''} encore ouverte${r.ouvertes > 1 ? 's' : ''}` : ''}` : 'Chargement…'}
        actions={<Bouton variante="secondaire" icone={<ArrowLeft className="size-4" aria-hidden />} onClick={() => navigate('/service')}>Retour</Bouton>}
      />

      {!r && <div className="grid grid-cols-2 gap-3 desk:grid-cols-4">{[0, 1, 2, 3].map((i) => <Squelette key={i} className="h-32" />)}</div>}
      {r?.tables === 0 && <Vide icone={<ClipboardList className="size-8" />} titre="Aucune commande aujourd'hui" texte="Le récap se remplit dès qu'une commande est envoyée en bar ou en cuisine." />}

      {r && r.tables > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 desk:grid-cols-4">
            <Chiffre titre="Chiffre d'affaires" icone={<Euro className="size-4" aria-hidden />} delai={0} valeur={prix(r.ca)} detail="TTC, hors annulations" />
            <Chiffre titre="Couverts" icone={<Users className="size-4" aria-hidden />} delai={60} valeur={String(r.couverts)} detail={`sur ${r.tables} table${r.tables > 1 ? 's' : ''}`} />
            <Chiffre titre="Ticket moyen" icone={<Euro className="size-4" aria-hidden />} delai={120} valeur={r.ticketMoyen === null ? '–' : prix(r.ticketMoyen)} detail="par couvert" />
            <Chiffre
              titre="Annulations"
              icone={<TriangleAlert className="size-4" aria-hidden />}
              delai={180}
              valeur={String(r.annulations)}
              detail={r.pertes ? `dont ${r.pertes} perte${r.pertes > 1 ? 's' : ''} · ${prix(r.montantPertes)}` : 'aucune perte'}
              alerte={r.pertes > 0}
            />
          </div>

          <p className="text-sm text-muted">Chaque table libérée ajoute son addition et ses couverts au CA du jour de la page Chiffres.</p>

          <section className="space-y-3" aria-labelledby="titre-delais">
            <TitreSection id="titre-delais" apres={<span className="text-sm text-muted">objectif : moins de {RETARD_TICKET_MIN} min</span>}>Temps de préparation</TitreSection>
            <div className="grid gap-3 desk:grid-cols-2">
              {(['bar', 'cuisine'] as const).map((poste, i) => {
                const m = r.tempsPrepa[poste];
                const lent = m !== null && m >= RETARD_TICKET_MIN;
                return (
                  <Carte key={poste} className={cn('animate-rise space-y-3 border-l-4 p-5', m === null ? 'border-l-line' : lent ? 'border-l-brique' : 'border-l-olive')} style={{ animationDelay: `${240 + i * 60}ms` }}>
                    <div className="flex items-center justify-between gap-3">
                      <p className="flex items-center gap-2 font-semibold">
                        <span className="inline-flex size-7 items-center justify-center rounded-field bg-prune-soft text-prune">{POSTES[poste].icone}</span>
                        {POSTES[poste].titre}
                      </p>
                      {m !== null && <Badge ton={lent ? 'alerte' : 'conforme'}>{lent ? 'Trop lent' : 'Dans les temps'}</Badge>}
                    </div>
                    <p className="display tabular flex items-baseline gap-2 text-[2rem]">
                      <Timer className="size-5 self-center text-muted" aria-hidden />
                      {m === null ? '–' : `${m.toLocaleString('fr-FR')} min`}
                    </p>
                    <Progression valeur={m === null ? 0 : m / (RETARD_TICKET_MIN * 2)} ton={lent ? 'brique' : 'olive'} label={`Délai moyen ${POSTES[poste].titre}`} />
                    <p className="text-sm text-muted">{r.lignesPretes[poste] ? `moyenne envoi → prêt sur ${r.lignesPretes[poste]} ligne${r.lignesPretes[poste] > 1 ? 's' : ''}` : 'aucune ligne prête pour le moment'}</p>
                  </Carte>
                );
              })}
            </div>
          </section>

          <section className="space-y-3" aria-labelledby="titre-top">
            <TitreSection id="titre-top">Top des ventes</TitreSection>
            <Carte className="animate-rise divide-y divide-line" style={{ animationDelay: '360ms' }}>
              {r.top.map((a, i) => (
                <div key={a.nom} className="flex items-center gap-3 px-4 py-3">
                  <span className={cn('tabular inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold', i === 0 ? 'bg-prune text-white' : 'bg-prune-soft text-prune')}>{i + 1}</span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-medium">{a.nom}</span>
                      <span className="tabular shrink-0 text-sm text-muted">{a.quantite} vendu{a.quantite > 1 ? 's' : ''} · {prix(a.ca)}</span>
                    </div>
                    <Progression valeur={a.quantite / (r.top[0]?.quantite || 1)} label={`Part de ${a.nom}`} />
                  </div>
                </div>
              ))}
            </Carte>
          </section>
        </>
      )}
    </div>
  );
}

function Chiffre({ titre, icone, valeur, detail, delai, alerte }: { titre: string; icone: ReactNode; valeur: string; detail: string; delai: number; alerte?: boolean }) {
  return (
    <div className="animate-rise rounded-card bg-surface p-5 shadow-card ring-1 ring-inset ring-line" style={{ animationDelay: `${delai}ms` }}>
      <p className="flex items-center gap-2 text-sm font-semibold text-muted">
        <span className={cn('inline-flex size-7 items-center justify-center rounded-field', alerte ? 'bg-brique-soft text-brique' : 'bg-prune-soft text-prune')}>{icone}</span>
        {titre}
      </p>
      <p className={cn('display tabular mt-3 text-[2rem] desk:text-[2.5rem]', alerte ? 'text-brique' : 'text-craie')}>{valeur}</p>
      <p className="mt-1 text-sm text-muted">{detail}</p>
    </div>
  );
}
