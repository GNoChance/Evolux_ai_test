import { createContext, useCallback, useContext, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { AlertTriangle, Check, Download, Info, RefreshCw, X, type LucideIcon } from 'lucide-react';
import { Bouton, cn } from '@/design/ui';
import { heureDe } from '@/data/rules';

export type TypeTicket = 'installer' | 'mise-a-jour' | 'alerte' | 'nouveau' | 'valide';

const STYLE: Record<TypeTicket, { icone: LucideIcon; pastille: string }> = {
  installer: { icone: Download, pastille: 'bg-prune-soft text-prune' },
  'mise-a-jour': { icone: RefreshCw, pastille: 'bg-prune-soft text-prune' },
  alerte: { icone: AlertTriangle, pastille: 'bg-brique-soft text-brique' },
  nouveau: { icone: Info, pastille: 'bg-craie/5 text-muted' },
  valide: { icone: Check, pastille: 'bg-olive-soft text-olive' },
};

let compteur = 13;
const prochainNumero = () => ++compteur;

export interface TicketProps {
  type: TypeTicket;
  titre: string;
  texte?: ReactNode;
  conseil?: ReactNode;
  action?: { label: string; onClick: () => void };
  onFermer: () => void;
  numero?: number;
  heure?: string;
}

/** Notification sobre (toast du logiciel Evolux-AI) : carte blanche, icône d'état, action, glisser pour fermer. */
export function Ticket({ type, titre, texte, conseil, action, onFermer, numero, heure }: TicketProps) {
  const [num] = useState(() => numero ?? prochainNumero());
  const [h] = useState(() => heure ?? heureDe(new Date().toISOString()));
  const [dx, setDx] = useState(0);
  const [part, setPart] = useState(false);
  const depart = useRef<number | null>(null);

  const fermer = useCallback(() => {
    setPart(true);
    setTimeout(onFermer, 220);
  }, [onFermer]);

  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    depart.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => depart.current !== null && setDx(e.clientX - depart.current);
  const up = () => {
    if (depart.current === null) return;
    depart.current = null;
    if (Math.abs(dx) > 90) fermer();
    else setDx(0);
  };

  const Icone = STYLE[type].icone;
  return (
    <div
      role={type === 'alerte' ? 'alert' : 'status'}
      data-numero={num}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      style={{ transform: part ? `translateX(${dx >= 0 ? 110 : -110}%)` : `translateX(${dx}px)`, opacity: part ? 0 : 1 - Math.min(Math.abs(dx) / 300, 0.6) }}
      className={cn('pointer-events-auto flex w-full max-w-[380px] touch-pan-y animate-ticket-in gap-3 rounded-card bg-surface p-4 text-craie shadow-panel ring-1 ring-inset ring-line', dx === 0 && !part ? 'transition-transform duration-300' : part && 'transition-all duration-200')}
    >
      <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full', STYLE[type].pastille)}>
        <Icone className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="font-semibold leading-snug">{titre}</p>
        {texte && <div className="mt-0.5 text-sm text-muted">{texte}</div>}
        {conseil && <p className="mt-1 text-xs text-muted">{conseil} · {h}</p>}
        {action && (
          <Bouton taille="s" variante={type === 'alerte' ? 'secondaire' : 'primaire'} onClick={action.onClick} className="mt-3">
            {action.label}
          </Bouton>
        )}
      </div>
      <button onClick={fermer} aria-label="Fermer la notification" className="-mr-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-field text-muted hover:bg-craie/5 hover:text-craie">
        <X className="size-4" />
      </button>
    </div>
  );
}

/** Pile : en bas à droite sur ordinateur, en bas au-dessus de la nav et de la safe area sur téléphone. Trois au plus. */
export function PileTickets({ children }: { children: ReactNode }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-3 px-4 bottom-[calc(env(safe-area-inset-bottom)+80px)] desk:inset-x-auto desk:bottom-4 desk:right-4 desk:items-end desk:px-0"
    >
      {children}
    </div>
  );
}

// ─── Retours utilisateur éphémères (« Réception validée », etc.) ───
type Retour = Omit<TicketProps, 'onFermer'> & { id: number };
const RetoursContexte = createContext<{ retours: Retour[]; notifier: (r: Omit<Retour, 'id' | 'numero'>) => number; retirer: (id: number) => void } | null>(null);

export function FournisseurRetours({ children }: { children: ReactNode }) {
  const [retours, setRetours] = useState<Retour[]>([]);
  const retirer = useCallback((id: number) => setRetours((r) => r.filter((x) => x.id !== id)), []);
  const notifier = useCallback(
    (r: Omit<Retour, 'id' | 'numero'>) => {
      const id = prochainNumero();
      setRetours((rs) => [...rs.slice(-1), { ...r, id, numero: id }]);
      if (r.type === 'valide') setTimeout(() => retirer(id), 5000);
      return id;
    },
    [retirer],
  );
  const valeur = useMemo(() => ({ retours, notifier, retirer }), [retours, notifier, retirer]);
  return <RetoursContexte.Provider value={valeur}>{children}</RetoursContexte.Provider>;
}

export function useRetours() {
  const c = useContext(RetoursContexte);
  if (!c) throw new Error('useRetours hors de FournisseurRetours');
  return c;
}
