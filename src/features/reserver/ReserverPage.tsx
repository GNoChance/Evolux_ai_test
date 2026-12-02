/**
 * Module de réservation côté client, public (hors AppShell, sans session).
 * Pensé pour vivre dans l'iframe ouverte par public/widget.js sur le site du restaurant ; marche aussi seul.
 * Vouvoiement : on parle au client du restaurant, pas à l'équipe.
 */
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { CircleCheck, X } from 'lucide-react';
import { surBaseBloquee } from '@/data/db';
import { ERREURS, raisonIndisponible, REGLES } from '@/data/reservations';
import { jourDe, jourLong } from '@/data/rules';
import type { Heure, Jour, Reservation } from '@/data/schemas';
import { ETABLISSEMENT } from '@/data/seed';
import { services } from '@/data/services';
import { paletteAccent } from '@/data/theme';
import { useData, useMaintenant } from '@/data/useData';
import { Bouton, Logo } from '@/design/ui';
import { BandeJours, ChampPersonnes, ChampsCoordonnees, COORDONNEES_VIDES, GrilleCreneaux, jourCourt, type Coordonnees } from '@/features/reservations/champs';

const dansUneIframe = typeof window !== 'undefined' && window.parent !== window;
const fermer = () => window.parent.postMessage({ type: 'evolux:fermer' }, '*');

// Habillage aux couleurs du restaurant, passé par widget.js (data-couleur, data-nom) dans l'adresse de l'iframe.
const reglages = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
const accent = paletteAccent(reglages.get('couleur'));
const NOM = reglages.get('nom')?.trim().slice(0, 60) || ETABLISSEMENT.nom;
const INITIALES =
  NOM === ETABLISSEMENT.nom
    ? ETABLISSEMENT.initiales
    : NOM.split(/s+/)
        .slice(0, 2)
        .map((m) => m[0]?.toLocaleUpperCase('fr'))
        .join('');
const THEME = (accent ? { '--color-prune': accent.prune, '--color-prune-dark': accent.dark, '--color-prune-soft': accent.soft } : undefined) as CSSProperties | undefined;
/** La signature garde le prune Evolux, quelle que soit la couleur du restaurant. */
const SIGNATURE = { '--color-prune': '#830034' } as CSSProperties;

export function ReserverPage() {
  const maintenant = useMaintenant();
  const auj = jourDe(maintenant);
  const [personnes, setPersonnes] = useState(2);
  const [jour, setJour] = useState<Jour>(auj);
  const [heure, setHeure] = useState<Heure | null>(null);
  const [coord, setCoord] = useState<Coordonnees>(COORDONNEES_VIDES);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [faite, setFaite] = useState<Reservation | null>(null);
  const [bloquee, setBloquee] = useState(false);

  useEffect(() => surBaseBloquee(() => setBloquee(true)), []);
  useEffect(() => {
    document.title = `Réserver · ${NOM}`;
    // Dans l'iframe, Échap n'atteint pas la page du resto : on lui demande de fermer.
    if (!dansUneIframe) return;
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer();
    document.addEventListener('keydown', touche);
    return () => document.removeEventListener('keydown', touche);
  }, []);

  const { data: creneaux, recharger } = useData(() => services.reservations.disponibilites(jour, personnes, 'en-ligne', maintenant), [jour, personnes, maintenant]);

  // Jour et groupe au moment où le client a choisi son heure : sert à distinguer
  // « il a changé de jour » (on efface sans rien dire) de « quelqu'un a pris la place » (on explique).
  const choix = useRef<{ jour: Jour; personnes: number } | null>(null);

  // Une heure choisie qui n'est plus disponible est effacée ; si le client n'y est pour rien, on lui dit pourquoi.
  useEffect(() => {
    if (!heure || !creneaux || creneaux.some((c) => c.heure === heure && c.disponible)) return;
    const memeChoix = choix.current?.jour === jour && choix.current.personnes === personnes;
    if (memeChoix) setErreur(raisonIndisponible(creneaux.find((c) => c.heure === heure)));
    setHeure(null);
  }, [creneaux, heure, jour, personnes]);

  const pret = !!heure && !!coord.nom.trim() && !!coord.telephone.trim() && !envoi;

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    if (!heure || envoi) return;
    setEnvoi(true);
    setErreur('');
    try {
      const r = await services.reservations.reserver({ jour, heure, personnes, nom: coord.nom, telephone: coord.telephone, email: coord.email, consentement: coord.consentement, note: coord.note, origine: 'en-ligne' });
      setFaite(r);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'La réservation a échoué, réessayez.';
      setErreur(message);
      if (message === ERREURS.complet || message === ERREURS.passe) {
        setHeure(null);
        recharger();
      }
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <main className="min-h-dvh bg-creme text-craie" style={THEME}>
      <div className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-surface shadow-panel">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-field bg-prune text-sm font-semibold text-white">{INITIALES}</span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{NOM}</p>
              <p className="text-xs text-muted">Réserver une table</p>
            </div>
          </div>
          {dansUneIframe && (
            <button type="button" onClick={fermer} aria-label="Fermer" className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-craie/5">
              <X className="size-5" />
            </button>
          )}
        </header>

        {bloquee ? (
          <p role="alert" className="m-5 rounded-field bg-brique-soft px-4 py-3 text-sm font-medium text-brique">Fermez les autres onglets de ce site puis rechargez la page.</p>
        ) : faite ? (
          <Confirmation r={faite} />
        ) : (
          <form onSubmit={(e) => void envoyer(e)} noValidate className="flex flex-1 flex-col gap-5 px-5 py-5">
            <ChampPersonnes
              valeur={personnes}
              onChange={setPersonnes}
              min={1}
              max={REGLES.personnesMaxEnLigne}
              aide={personnes >= REGLES.personnesMaxEnLigne ? 'Pour plus de 8 personnes, appelez-nous au 01 00 00 00 00.' : undefined}
            />
            <BandeJours debut={auj} nbJours={REGLES.joursAVenir + 1} valeur={jour} onChange={setJour} />
            <div className="space-y-1.5">
              <p className="block text-[0.8125rem] font-semibold text-muted">Heure</p>
              {creneaux ? (
                <GrilleCreneaux
                  creneaux={creneaux}
                  valeur={heure}
                  onChange={(h) => {
                    choix.current = { jour, personnes };
                    setHeure(h);
                    setErreur('');
                  }}
                  vide={jour === auj ? 'Plus de créneau aujourd’hui, choisissez un autre jour.' : 'Complet ce jour-là, choisissez un autre jour.'}
                />
              ) : (
                <div aria-hidden className="h-32 animate-pulse rounded-field bg-craie/5" />
              )}
            </div>
            <ChampsCoordonnees
              valeurs={coord}
              onChange={setCoord}
              notePlaceholder="Allergie, poussette, anniversaire…"
              consentementLabel="J'accepte de recevoir les nouvelles du restaurant par e-mail. Désinscription possible à tout moment."
            />

            <div className="mt-auto space-y-2 pt-1">
              <p role="alert" className="min-h-5 text-sm font-medium text-brique">{erreur}</p>
              <Bouton type="submit" taille="l" plein disabled={!pret}>
                {envoi ? 'Réservation…' : heure ? `Réserver pour ${personnes} · ${jourCourt(jour)} ${heure}` : 'Choisissez une heure'}
              </Bouton>
            </div>
          </form>
        )}

        <footer className="border-t border-line px-5 py-3 text-center text-xs text-muted" style={SIGNATURE}>
          Réservation par <Logo className="text-xs text-muted" />
        </footer>
      </div>
    </main>
  );
}

function Confirmation({ r }: { r: Reservation }) {
  return (
    <section aria-live="polite" className="flex flex-1 animate-rise flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="inline-flex size-14 items-center justify-center rounded-full bg-olive-soft text-olive">
        <CircleCheck className="size-7" aria-hidden />
      </span>
      <h1 className="text-xl font-semibold">Votre table est réservée</h1>
      <p className="text-muted">
        <span className="inline-block first-letter:uppercase">{jourLong(r.jour)}</span> à {r.heure}
        <br />
        {r.personnes} {r.personnes > 1 ? 'personnes' : 'personne'} · au nom de {r.nom}
      </p>
      <p className="text-sm text-muted">{NOM} vous attend. Pour modifier ou annuler, appelez le restaurant.</p>
      {dansUneIframe && (
        <Bouton variante="secondaire" taille="l" className="mt-4" onClick={fermer}>
          Fermer
        </Bouton>
      )}
    </section>
  );
}
