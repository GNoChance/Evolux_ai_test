import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { cn } from '@/design/ui';
import { jourLong } from '@/data/rules';

export type Tache = { texte: string; to: string; fait?: boolean; urgent?: boolean };

const cleDuJour = (jour: string) => `evolux.carnet.${jour}`;

/** Coches posées à la main dans le carnet, gardées sur l'appareil pour la journée. */
function useCochesDuJour(jour: string) {
  const [coches, setCoches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(cleDuJour(jour)) ?? '[]') as string[];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(cleDuJour(jour), JSON.stringify(coches));
    } catch {
      /* stockage indisponible : les coches restent le temps de la page */
    }
  }, [jour, coches]);
  const basculer = (texte: string) => setCoches((c) => (c.includes(texte) ? c.filter((t) => t !== texte) : [...c, texte]));
  return { coches, basculer };
}

/**
 * Le petit carnet de l'accueil : spirale, lignes de cahier, marge, titre manuscrit.
 * Il se pose en arrivant ; une coche se dessine au feutre et une rature barre la ligne.
 */
export function Carnet({ taches, jour, chargee }: { taches: Tache[]; jour: string; chargee: boolean }) {
  const { coches, basculer } = useCochesDuJour(jour);
  const lignes = taches.map((t) => ({ ...t, faite: t.fait || coches.includes(t.texte) }));
  const restantes = lignes.filter((l) => !l.faite).length;
  // Les lignes déjà faites au chargement s'affichent sans rejouer l'animation.
  const [dejaFaites] = useState(() => new Set(taches.filter((t) => t.fait).map((t) => t.texte)));

  return (
    <div className="animate-carnet-pose relative pt-3 [--penche:-1.6deg]">
      {/* Spirale */}
      <div aria-hidden className="absolute inset-x-5 top-0 z-10 flex justify-between">
        {Array.from({ length: 13 }, (_, i) => (
          <span key={i} className="relative h-6 w-2.5">
            <span className="absolute inset-x-0 top-0 h-5 rounded-full bg-linear-to-b from-craie/70 via-craie/35 to-craie/60 shadow-[0_1px_0_rgb(0_0_0/0.15)]" />
            <span className="absolute bottom-0 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-creme ring-1 ring-craie/15" />
          </span>
        ))}
      </div>

      <div className="relative overflow-hidden rounded-card bg-carnet pb-4 pt-6 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_10px_24px_-12px_rgb(0_0_0/0.18)] ring-1 ring-inset ring-line">
        {/* Marge rouge */}
        <div aria-hidden className="absolute bottom-0 left-11 top-0 w-px bg-brique/35" />

        <div className="flex items-end justify-between gap-3 pl-14 pr-5">
          <div>
            <h2 id="afaire" className="font-hand text-[1.9rem] leading-none text-prune">À faire du service</h2>
            <p className="mt-1 text-xs text-muted first-letter:uppercase">{jourLong(jour)}</p>
          </div>
          {chargee && (
            <p className={cn('-rotate-3 font-hand text-2xl leading-none', restantes ? 'text-orange' : 'text-olive')} aria-live="polite">
              {restantes ? `${restantes} à faire !` : 'tout est fait !'}
            </p>
          )}
        </div>

        <ul className="mt-3 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_47px,var(--color-line)_47px,var(--color-line)_48px)] bg-[length:100%_48px] [background-position:0_0]">
          {!chargee && <li className="h-48" />}
          {chargee && lignes.length === 0 && <li className="flex h-12 items-center pl-14 font-hand text-2xl text-olive">Rien à faire. Bon service !</li>}
          {lignes.map((l, i) => (
            <li key={l.texte} className="animate-ligne flex h-12 items-center gap-3 pl-[2.6rem] pr-4" style={{ animationDelay: `${260 + i * 70}ms` }}>
              <CaseACocher
                cochee={l.faite}
                instantane={dejaFaites.has(l.texte)}
                verrouillee={!!l.fait}
                onClick={() => basculer(l.texte)}
                label={l.texte}
              />
              <Link to={l.to} className="group relative min-w-0 flex-1 py-2">
                <span className={cn('block truncate text-[0.9375rem] transition-colors', l.faite ? 'text-muted' : 'text-craie group-hover:text-prune', l.urgent && !l.faite && 'font-medium')}>
                  {l.texte}
                </span>
                {l.faite && (
                  <span
                    aria-hidden
                    className={cn('absolute left-0 right-0 top-1/2 h-[2px] -translate-y-1/2 -rotate-[0.6deg] rounded-full bg-orange/80', !dejaFaites.has(l.texte) && 'trait-rature')}
                  />
                )}
              </Link>
              {l.urgent && !l.faite && <span className="shrink-0 -rotate-2 font-hand text-xl leading-none text-brique">urgent</span>}
            </li>
          ))}
        </ul>

        <p className="mt-2 pl-14 pr-5 font-hand text-lg text-muted">→ coche ce qui est fait</p>
      </div>
    </div>
  );
}

function CaseACocher({ cochee, instantane, verrouillee, onClick, label }: { cochee: boolean; instantane: boolean; verrouillee: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={cochee}
      aria-label={`${label} : ${cochee ? 'fait' : 'à faire'}`}
      disabled={verrouillee}
      title={verrouillee ? 'Fait dans le module' : undefined}
      onClick={onClick}
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-field outline-none focus-visible:ring-2 focus-visible:ring-prune disabled:cursor-default"
    >
      {/* Case tracée à la main */}
      <svg viewBox="0 0 24 24" className="size-[22px] text-craie/55" aria-hidden>
        <path d="M4.2 4.6c5-.6 10.3-.5 15.4-.1.4 5 .3 10.2-.1 15.2-5.1.4-10.2.5-15.3 0-.4-5-.4-10.1 0-15.1z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      {cochee && (
        <svg viewBox="0 0 24 24" className="absolute size-7 -translate-y-0.5 translate-x-0.5 text-prune" aria-hidden>
          <path
            d="M5 12.8c1.6 1.4 3 3 4.2 4.9C11.6 12.4 15 7.6 20.5 3.6"
            pathLength={1}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={instantane ? undefined : 'trait-encre'}
          />
        </svg>
      )}
    </button>
  );
}
