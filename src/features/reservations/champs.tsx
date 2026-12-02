/** Briques de formulaire partagées par le module client (/reserver) et la feuille « Ajouter » de l'équipe. */
import { useId, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { ajouterJours, dateDe } from '@/data/rules';
import type { CreneauDispo, Heure, Jour, Service } from '@/data/schemas';
import { cn } from '@/design/ui';

export const jourCourt = (jour: Jour) => new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(dateDe(jour));

const LIBELLE_SERVICE: Record<Service, string> = { midi: 'Midi', soir: 'Soir' };

export const champ = 'h-12 w-full rounded-[12px] bg-surface px-4 font-medium text-craie ring-1 ring-inset ring-line-strong outline-none transition-shadow focus:ring-2 focus:ring-prune';
const etiquette = 'block text-[0.8125rem] font-semibold text-muted';

export function ChampPersonnes({ valeur, onChange, min, max, aide }: { valeur: number; onChange: (n: number) => void; min: number; max: number; aide?: ReactNode }) {
  const bouton = 'inline-flex size-11 items-center justify-center rounded-full bg-surface text-craie ring-1 ring-inset ring-line-strong hover:bg-creme disabled:pointer-events-none disabled:opacity-40';
  return (
    <div className="space-y-1.5">
      <p className={etiquette} id="personnes">Personnes</p>
      <div role="group" aria-labelledby="personnes" className="flex items-center gap-4">
        <button type="button" className={bouton} onClick={() => onChange(valeur - 1)} disabled={valeur <= min} aria-label="Une personne de moins">
          <Minus className="size-4" aria-hidden />
        </button>
        <output aria-live="polite" className="tabular min-w-8 text-center text-xl font-semibold">{valeur}</output>
        <button type="button" className={bouton} onClick={() => onChange(valeur + 1)} disabled={valeur >= max} aria-label="Une personne de plus">
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
      {aide && <p className="text-sm text-muted">{aide}</p>}
    </div>
  );
}

export function BandeJours({ debut, nbJours, valeur, onChange, sousTitre, label = 'Date' }: { debut: Jour; nbJours: number; valeur: Jour; onChange: (j: Jour) => void; sousTitre?: (j: Jour) => ReactNode; label?: string }) {
  const jours = Array.from({ length: nbJours }, (_, i) => ajouterJours(debut, i));
  return (
    <div className="space-y-1.5">
      <p className={etiquette}>{label}</p>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
        {jours.map((j) => {
          const d = dateDe(j);
          const actif = j === valeur;
          return (
            <button
              key={j}
              type="button"
              onClick={() => onChange(j)}
              aria-pressed={actif}
              aria-label={new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d)}
              className={cn(
                'flex min-w-[3.5rem] shrink-0 flex-col items-center rounded-field px-1 py-2 transition-colors',
                actif ? 'bg-prune-soft text-prune ring-1 ring-inset ring-prune/30' : 'bg-surface shadow-card ring-1 ring-inset ring-line hover:ring-line-strong',
              )}
            >
              <span className={cn('text-xs capitalize', actif ? 'text-prune/80' : 'text-muted')}>{new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(d).replace('.', '')}</span>
              <span className="tabular text-lg font-semibold">{d.getDate()}</span>
              {sousTitre && <span className={cn('tabular text-[0.6875rem]', actif ? 'text-prune/80' : 'text-muted')}>{sousTitre(j)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function GrilleCreneaux({ creneaux, valeur, onChange, vide }: { creneaux: CreneauDispo[]; valeur: Heure | null; onChange: (h: Heure) => void; vide: string }) {
  if (!creneaux.length || !creneaux.some((c) => c.disponible)) {
    return <p className="rounded-field bg-craie/5 px-4 py-3 text-sm text-muted">{vide}</p>;
  }
  return (
    <div className="space-y-3">
      {(['midi', 'soir'] as const).map((service) => {
        const duService = creneaux.filter((c) => c.service === service);
        const complet = !duService.some((c) => c.disponible);
        return (
          <fieldset key={service} className="space-y-1.5">
            <legend className="mb-1.5 flex w-full items-baseline justify-between text-[0.8125rem] font-semibold text-muted">
              {LIBELLE_SERVICE[service]}
              {complet && <span className="font-medium">Complet</span>}
            </legend>
            <div className="grid grid-cols-4 gap-1.5">
              {duService.map((c) => {
                const actif = c.heure === valeur;
                return (
                  <button
                    key={c.heure}
                    type="button"
                    disabled={!c.disponible}
                    aria-pressed={actif}
                    onClick={() => onChange(c.heure)}
                    className={cn(
                      'tabular h-11 rounded-field text-[0.9375rem] font-semibold transition-colors disabled:pointer-events-none disabled:text-muted/50 disabled:line-through disabled:ring-line',
                      actif ? 'bg-prune text-white' : 'bg-surface text-craie ring-1 ring-inset ring-line-strong hover:bg-creme',
                    )}
                  >
                    {c.heure}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

export interface Coordonnees {
  nom: string;
  telephone: string;
  email: string;
  consentement: boolean;
  note: string;
}

export const COORDONNEES_VIDES: Coordonnees = { nom: '', telephone: '', email: '', consentement: false, note: '' };

export function ChampsCoordonnees({
  valeurs,
  onChange,
  notePlaceholder,
  consentementLabel,
  apresTelephone,
}: {
  valeurs: Coordonnees;
  onChange: (v: Coordonnees) => void;
  notePlaceholder: string;
  /** Phrase de la case « nouvelles par e-mail » (vouvoiement côté client, côté équipe : « Le client accepte… »). */
  consentementLabel: ReactNode;
  /** Affiché juste sous le nom et le téléphone (ex. « Client connu »). */
  apresTelephone?: ReactNode;
}) {
  const id = useId();
  const sansEmail = !valeurs.email.trim();
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-nom`} className={etiquette}>Nom</label>
          <input id={`${id}-nom`} autoComplete="name" value={valeurs.nom} onChange={(e) => onChange({ ...valeurs, nom: e.target.value })} className={champ} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-tel`} className={etiquette}>Téléphone</label>
          <input id={`${id}-tel`} type="tel" inputMode="tel" autoComplete="tel" value={valeurs.telephone} onChange={(e) => onChange({ ...valeurs, telephone: e.target.value })} className={champ} />
        </div>
      </div>
      {apresTelephone}
      <div className="space-y-1.5">
        <label htmlFor={`${id}-email`} className={etiquette}>E-mail <span className="font-normal">(facultatif)</span></label>
        <input
          id={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={120}
          value={valeurs.email}
          // Sans e-mail, la case n'a pas de sens : on la décoche pour ne jamais garder un accord orphelin.
          onChange={(e) => onChange({ ...valeurs, email: e.target.value, consentement: e.target.value.trim() ? valeurs.consentement : false })}
          className={champ}
        />
        <label className={cn('flex min-h-11 items-start gap-3 pt-1 text-sm', sansEmail ? 'cursor-not-allowed text-muted/60' : 'cursor-pointer text-muted')}>
          <input
            type="checkbox"
            checked={valeurs.consentement}
            disabled={sansEmail}
            onChange={(e) => onChange({ ...valeurs, consentement: e.target.checked })}
            className="mt-0.5 size-5 shrink-0 accent-prune"
          />
          <span>{consentementLabel}</span>
        </label>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-note`} className={etiquette}>Note <span className="font-normal">(facultatif)</span></label>
        <input id={`${id}-note`} maxLength={200} value={valeurs.note} placeholder={notePlaceholder} onChange={(e) => onChange({ ...valeurs, note: e.target.value })} className={cn(champ, 'placeholder:font-normal placeholder:text-muted/70')} />
      </div>
    </div>
  );
}
