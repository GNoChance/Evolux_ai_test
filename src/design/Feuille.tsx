import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** Feuille modale : glisse du bas sur téléphone, centrée sur ordinateur. */
export function Feuille({ ouverte, onFermer, titre, surtitre, children, pied }: { ouverte: boolean; onFermer: () => void; titre: string; surtitre?: string; children: ReactNode; pied?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const fermerRef = useRef(onFermer);
  fermerRef.current = onFermer; // évite de relancer l'effet (et de revoler le focus) à chaque rendu du parent

  useEffect(() => {
    if (!ouverte) return;
    const precedent = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const cible = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not([data-fermer])') ?? ref.current;
      cible?.focus();
    }, 50);
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermerRef.current();
    document.addEventListener('keydown', touche);
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', touche);
      document.body.style.overflow = '';
      precedent?.focus();
    };
  }, [ouverte]);

  if (!ouverte) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center desk:items-center">
      <div className="absolute inset-0 animate-fade-in bg-craie/40" onClick={onFermer} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className="relative flex max-h-[92dvh] w-full animate-sheet-in flex-col rounded-t-sheet bg-surface pb-safe shadow-panel outline-none desk:max-w-lg desk:animate-rise desk:rounded-sheet desk:pb-0"
      >
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-craie/15 desk:hidden" aria-hidden />
        <header className="flex items-start justify-between gap-4 px-6 pb-2 pt-4">
          <div>
            {surtitre && <p className="text-sm text-muted">{surtitre}</p>}
            <h2 id={id} className="mt-0.5 text-xl font-semibold text-craie">{titre}</h2>
          </div>
          <button data-fermer onClick={onFermer} aria-label="Fermer" className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-craie/5">
            <X className="size-5" />
          </button>
        </header>
        <div className="overflow-y-auto px-6 pb-4">{children}</div>
        {pied && <footer className="border-t border-line px-6 py-4">{pied}</footer>}
      </div>
    </div>,
    document.body,
  );
}
