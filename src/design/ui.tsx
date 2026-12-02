import { forwardRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';

export const cn = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

// ─── Bouton : un seul bouton plein (prune) par vue, le reste en secondaire ───
type StyleBouton = 'primaire' | 'secondaire' | 'encre' | 'fantome' | 'doux' | 'danger' | 'lancer' | 'valider';
const STYLES_BOUTON: Record<StyleBouton, string> = {
  primaire: 'bg-prune text-white shadow-card hover:bg-prune-dark active:bg-prune-dark',
  secondaire: 'bg-surface text-craie shadow-card ring-1 ring-inset ring-line-strong hover:bg-creme',
  encre: 'bg-craie text-white hover:bg-charcoal',
  fantome: 'bg-transparent text-craie hover:bg-craie/5',
  doux: 'bg-prune-soft text-prune hover:brightness-[0.97]',
  danger: 'bg-surface text-brique ring-1 ring-inset ring-brique/40 hover:bg-brique-soft',
  /** Production : lancer une préparation (à faire, orange). */
  lancer: 'bg-orange-soft text-ambre shadow-card ring-1 ring-inset ring-orange/50 hover:bg-orange/20',
  /** Production et salle : valider (prêt, servi), olive. */
  valider: 'bg-olive text-white shadow-card hover:brightness-110',
};
const TAILLES_BOUTON = { s: 'h-9 px-3 text-sm gap-1.5', m: 'h-11 px-4 text-[0.9375rem] gap-2', l: 'h-12 px-5 text-base gap-2' };
const TAILLES_CARRE = { s: 'size-9', m: 'size-11', l: 'size-12' };

type BoutonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: StyleBouton;
  taille?: keyof typeof TAILLES_BOUTON;
  plein?: boolean;
  /** Bouton carré qui ne contient qu'une icône (aria-label obligatoire). */
  carre?: boolean;
  icone?: ReactNode;
  iconeApres?: ReactNode;
};

export const Bouton = forwardRef<HTMLButtonElement, BoutonProps>(function Bouton(
  { variante = 'primaire', taille = 'm', plein, carre, icone, iconeApres, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-field font-semibold transition-[background,filter,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40',
        STYLES_BOUTON[variante],
        carre ? TAILLES_CARRE[taille] : TAILLES_BOUTON[taille],
        '[&>svg]:shrink-0',
        plein && 'w-full',
        className,
      )}
      {...rest}
    >
      {icone}
      {children}
      {iconeApres}
    </button>
  );
});

// ─── Badge : un point de couleur + un mot, jamais la couleur seule ───
export type TonBadge = 'conforme' | 'alerte' | 'afaire' | 'marque' | 'neutre';
const TONS: Record<TonBadge, { fond: string; point: string }> = {
  conforme: { fond: 'bg-olive-soft text-olive', point: 'bg-olive' },
  alerte: { fond: 'bg-brique-soft text-brique', point: 'bg-brique' },
  afaire: { fond: 'bg-orange-soft text-ambre', point: 'bg-orange' },
  marque: { fond: 'bg-prune-soft text-prune', point: 'bg-prune' },
  neutre: { fond: 'bg-craie/5 text-muted', point: 'bg-muted/60' },
};
export function Badge({ ton = 'neutre', children, className }: { ton?: TonBadge; children: ReactNode; className?: string }) {
  const t = TONS[ton];
  return (
    <span className={cn('inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-badge px-2 text-xs font-medium', t.fond, className)}>
      <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', t.point)} />
      {children}
    </span>
  );
}

// ─── Surtitre ───
export function Surtitre({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-sm text-muted', className)}>{children}</p>;
}

// ─── Logo : Evolux·AI, point prune ───
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('display inline-flex items-baseline text-xl text-craie', className)}>
      Evolux<span className="mx-[0.06em] text-prune">·</span>AI
    </span>
  );
}

// ─── Carte ───
export function Carte({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={cn('rounded-card bg-surface shadow-card ring-1 ring-inset ring-line', className)} style={style}>{children}</div>;
}

// ─── Barre de progression ───
export function Progression({ valeur, ton = 'prune', className, label }: { valeur: number; ton?: 'prune' | 'orange' | 'brique' | 'olive'; className?: string; label: string }) {
  const couleur = { prune: 'bg-prune', orange: 'bg-orange', brique: 'bg-brique', olive: 'bg-olive' }[ton];
  const pct = Math.round(Math.max(0, Math.min(1, valeur)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className={cn('h-1.5 overflow-hidden rounded-full bg-line', className)}>
      <div className={cn('h-full rounded-full transition-[width] duration-700 ease-out-soft', couleur)} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ─── Ligne de liste ───
type LigneProps = {
  titre: ReactNode;
  detail?: ReactNode;
  avant?: ReactNode;
  apres?: ReactNode;
  to?: string;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
};
export function Ligne({ titre, detail, avant, apres, to, onClick, chevron = !!(to || onClick), className }: LigneProps) {
  const contenu = (
    <>
      {avant && <span className="shrink-0">{avant}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-craie">{titre}</span>
        {detail && <span className="block truncate text-sm text-muted">{detail}</span>}
      </span>
      {apres}
      {chevron && <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />}
    </>
  );
  const base = cn('flex min-h-14 w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left shadow-card ring-1 ring-inset ring-line', className);
  if (to) return <Link to={to} className={cn(base, 'transition-colors hover:ring-line-strong')}>{contenu}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cn(base, 'transition-colors hover:ring-line-strong')}>{contenu}</button>;
  return <div className={base}>{contenu}</div>;
}

// ─── Pastille (initiale ou icône) ───
export function Pastille({ children, ton = 'prune-soft', taille = 40 }: { children: ReactNode; ton?: 'prune-soft' | 'prune' | 'neutre' | 'brique-soft' | 'olive-soft'; taille?: 32 | 40 | 48 }) {
  const t = { 'prune-soft': 'bg-prune-soft text-prune', prune: 'bg-prune text-white', neutre: 'bg-craie/5 text-muted', 'brique-soft': 'bg-brique-soft text-brique', 'olive-soft': 'bg-olive-soft text-olive' }[ton];
  const s = { 32: 'size-8 text-sm', 40: 'size-10', 48: 'size-12 text-lg' }[taille];
  return <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', t, s)}>{children}</span>;
}

// ─── Sélecteur segmenté ───
export function Segmente<T extends string>({ options, valeur, onChange, label, className }: { options: Array<{ valeur: T; label: string; compte?: number }>; valeur: T; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cn('-mx-4 overflow-x-auto px-4 [scrollbar-width:none] desk:mx-0 desk:px-0', className)}>
      <div className="inline-flex gap-0.5 rounded-field bg-craie/5 p-0.5">
        {options.map((o) => {
          const actif = o.valeur === valeur;
          return (
            <button
              key={o.valeur}
              role="tab"
              aria-selected={actif}
              onClick={() => onChange(o.valeur)}
              className={cn('inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 text-[0.9375rem] transition-colors', actif ? 'bg-surface font-semibold text-craie shadow-card' : 'font-medium text-muted hover:text-craie')}
            >
              {o.label}
              {o.compte !== undefined && <span className={cn('tabular text-sm', actif ? 'text-prune' : 'text-muted/80')}>{o.compte}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── En-tête de page ───
export function EnTetePage({ surtitre, titre, actions }: { surtitre: ReactNode; titre: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex animate-rise flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="display text-[1.75rem] desk:text-[2rem]">{titre}</h1>
        <Surtitre className="mt-1">{surtitre}</Surtitre>
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}

// ─── Titre de section ───
export function TitreSection({ children, apres, id }: { children: ReactNode; apres?: ReactNode; id?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-base font-semibold text-craie">{children}</h2>
      {apres}
    </div>
  );
}

// ─── État vide : une phrase + une explication ───
export function Vide({ titre, texte, icone }: { titre: string; texte: string; icone: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface px-6 py-12 text-center ring-1 ring-inset ring-line">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-craie/5 text-muted">{icone}</span>
      <p className="mt-1 font-semibold text-craie">{titre}</p>
      <p className="max-w-[34ch] text-sm text-muted">{texte}</p>
    </div>
  );
}

// ─── Squelette de chargement ───
export function Squelette({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-card bg-craie/5', className)} />;
}
