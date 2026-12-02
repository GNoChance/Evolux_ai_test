import { useNavigate } from 'react-router';
import { ArrowLeft, CheckCircle2, ChefHat, Flame, Timer, Wine } from 'lucide-react';
import { services, type TicketPoste } from '@/data/services';
import { useData, useMaintenant } from '@/data/useData';
import { heureDe } from '@/data/rules';
import type { CSSProperties } from 'react';
import type { LigneCommande, PosteProduction } from '@/data/schemas';
import { Badge, Bouton, Carte, cn, EnTetePage, Progression, Squelette, Vide } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';
import { BadgeAllergie } from './BadgeAllergie';
import { FLASH_STATUT, LIBELLE_STATUT, LISERE_STATUT, minutesDepuis, RETARD_TICKET_MIN, TON_STATUT } from './libelles';

const POSTES: Record<PosteProduction, { titre: string; vide: string }> = {
  bar: { titre: 'Bar', vide: 'Les boissons envoyées par la salle arrivent ici.' },
  cuisine: { titre: 'Cuisine', vide: 'Les plats envoyés par la salle arrivent ici.' },
};

/** Écran de production : une seule page, paramétrée par le poste (bar ou cuisine). */
export function ProductionPage({ poste }: { poste: PosteProduction }) {
  const navigate = useNavigate();
  const maintenant = useMaintenant(10_000);
  const { notifier } = useRetours();
  const { data: tickets } = useData(() => services.commande.ticketsPoste(poste), [poste]);
  const Icone = poste === 'bar' ? Wine : ChefHat;

  const agir = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      notifier({ type: 'alerte', titre: 'Action impossible', texte: e instanceof Error ? e.message : String(e) });
    }
  };

  const nbLignes = tickets?.reduce((s, t) => s + t.lignes.filter((l) => l.statut === 'envoyee' || l.statut === 'en-preparation').length, 0) ?? 0;

  return (
    <div className="space-y-6">
      <EnTetePage
        titre={POSTES[poste].titre}
        surtitre={tickets ? (nbLignes ? `${nbLignes} ligne${nbLignes > 1 ? 's' : ''} à préparer · ${tickets.length} table${tickets.length > 1 ? 's' : ''}` : 'Rien à préparer') : 'Chargement…'}
        actions={<Bouton variante="secondaire" icone={<ArrowLeft className="size-4" aria-hidden />} onClick={() => navigate('/service')}>Retour</Bouton>}
      />
      {!tickets && <div className="grid gap-3 desk:grid-cols-2"><Squelette className="h-40" /><Squelette className="h-40" /></div>}
      {tickets?.length === 0 && <Vide icone={<Icone className="size-8" />} titre="Aucun ticket" texte={POSTES[poste].vide} />}
      <ul className="grid items-start gap-3 desk:grid-cols-2">
        {tickets?.map((t) => (
          <li key={t.commandeId} className="animate-rise">
            <Ticket ticket={t} maintenant={maintenant} onAgir={agir} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ticket({ ticket, maintenant, onAgir }: { ticket: TicketPoste; maintenant: Date; onAgir: (fn: () => Promise<unknown>) => Promise<void> }) {
  const attente = minutesDepuis(ticket.depuis, maintenant);
  const enRetard = attente >= RETARD_TICKET_MIN && ticket.lignes.some((l) => l.statut === 'envoyee' || l.statut === 'en-preparation');
  const actives = ticket.lignes.filter((l) => l.statut !== 'annulee');
  const pretes = actives.filter((l) => l.statut === 'prete').length;
  const avancement = actives.length ? actives.reduce((s, l) => s + (l.statut === 'prete' ? 1 : l.statut === 'en-preparation' ? 0.5 : 0), 0) / actives.length : 0;
  return (
    <Carte className={cn('overflow-hidden border-t-4', enRetard ? 'border-t-brique ring-brique/50' : pretes === actives.length && actives.length > 0 ? 'border-t-olive' : 'border-t-transparent')}>
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-lg font-semibold">{ticket.tableNom}</p>
          <p className="text-sm text-muted">{ticket.couverts} couvert{ticket.couverts > 1 ? 's' : ''} · envoyé à {heureDe(ticket.depuis)}</p>
        </div>
        <span className={cn('tabular inline-flex items-center gap-1.5 text-lg font-semibold', enRetard ? 'text-brique' : 'text-craie')} aria-label={`${attente} minutes d'attente`}>
          <Timer className="size-5" aria-hidden />
          {attente} min
        </span>
      </header>
      {actives.length > 0 && (
        <div className="flex items-center gap-3 border-b border-line px-4 py-2">
          <Progression valeur={avancement} ton={enRetard ? 'brique' : 'olive'} className="flex-1" label={`Avancement de ${ticket.tableNom}`} />
          <span className="tabular text-sm font-medium text-muted">{pretes}/{actives.length} prête{pretes > 1 ? 's' : ''}</span>
        </div>
      )}
      <ul className="divide-y divide-line">
        {ticket.lignes.map((l) => (
          <li key={l.id}>
            <LigneTicket key={l.statut} ligne={l} commandeId={ticket.commandeId} onAgir={onAgir} />
          </li>
        ))}
      </ul>
    </Carte>
  );
}

function LigneTicket({ ligne: l, commandeId, onAgir }: { ligne: LigneCommande; commandeId: string; onAgir: (fn: () => Promise<unknown>) => Promise<void> }) {
  const annulee = l.statut === 'annulee';
  return (
    <div
      className={cn('animate-statut space-y-2 border-l-4 px-4 py-3', LISERE_STATUT[l.statut], annulee && 'bg-brique-soft/50')}
      style={{ '--flash': FLASH_STATUT[l.statut] } as CSSProperties}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn('text-lg font-semibold', annulee && 'text-muted line-through')}>{l.quantite} × {l.nom}</p>
          {l.options && <p className={cn('font-medium', annulee && 'line-through')}>{l.options}</p>}
          {l.note && <p className={cn('text-sm text-muted', annulee && 'line-through')}>{l.note}</p>}
        </div>
        <Badge ton={TON_STATUT[l.statut]}>{LIBELLE_STATUT[l.statut]}</Badge>
      </div>
      {l.allergie && !annulee && <BadgeAllergie texte={l.allergie} />}
      {annulee && <p className="text-sm font-semibold text-brique">Annulée : {l.motifAnnulation}</p>}
      {l.statut === 'envoyee' && (
        <div className="flex gap-2">
          <Bouton variante="lancer" taille="l" className="flex-1" icone={<Flame className="size-5" aria-hidden />} onClick={() => onAgir(() => services.commande.avancer(commandeId, l.id, 'en-preparation'))}>Je prépare</Bouton>
        </div>
      )}
      {l.statut === 'en-preparation' && (
        <div className="flex gap-2">
          <Bouton variante="valider" taille="l" className="flex-1" icone={<CheckCircle2 className="size-5" aria-hidden />} onClick={() => onAgir(() => services.commande.avancer(commandeId, l.id, 'prete'))}>Prêt</Bouton>
        </div>
      )}
      {l.statut === 'prete' && (
        <p className="flex items-center gap-1.5 text-sm font-medium text-olive">
          <CheckCircle2 className="animate-coche size-4" aria-hidden />
          Prêt{l.preteA ? ` à ${heureDe(l.preteA)}` : ''} : en attente du serveur.
        </p>
      )}
    </div>
  );
}
