import { TriangleAlert } from 'lucide-react';
import { cn } from '@/design/ui';

/** Badge rouge plein : une allergie ne doit jamais passer inaperçue, ni chez le serveur ni en production. */
export function BadgeAllergie({ texte, className }: { texte: string; className?: string }) {
  return (
    <span className={cn('inline-flex min-h-6 items-center gap-1.5 rounded-badge bg-brique px-2 py-0.5 text-sm font-bold text-white', className)}>
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <span>Allergie : {texte}</span>
    </span>
  );
}
