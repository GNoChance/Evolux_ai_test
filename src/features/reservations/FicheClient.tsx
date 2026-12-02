/**
 * Fiche client (équipe) : reconstituée à partir des réservations du même numéro.
 * Notes de l'équipe modifiables ; export et suppression pour le RGPD.
 */
import { useEffect, useId, useState } from 'react';
import { Download, Mail, Phone, Trash2 } from 'lucide-react';
import type { FicheClient } from '@/data/clients';
import type { StatutReservation } from '@/data/schemas';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { Feuille } from '@/design/Feuille';
import { Badge, Bouton, classesBouton, cn, type TonBadge } from '@/design/ui';
import { useRetours } from '@/pwa/Ticket';
import { champ, jourCourt } from './champs';

const STATUT: Record<StatutReservation, { label: string; ton: TonBadge }> = {
  confirmee: { label: 'À venir', ton: 'neutre' },
  arrivee: { label: 'Arrivée', ton: 'afaire' },
  installee: { label: 'Installée', ton: 'afaire' },
  terminee: { label: 'Venue', ton: 'conforme' },
  absente: { label: 'Absente', ton: 'alerte' },
  annulee: { label: 'Annulée', ton: 'neutre' },
};
export const telAffiche = (t: string) => (/^0\d{9}$/.test(t) ? t.replace(/(\d{2})(?=\d)/g, '$1 ') : t);
const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Télécharge un fichier généré dans le navigateur (aucun serveur). */
export function telecharger(nom: string, contenu: string, type: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FicheClientFeuille({ telephone, onFermer }: { telephone: string | null; onFermer: () => void }) {
  const { data: fiche } = useData(() => (telephone ? services.clients.fiche(telephone) : Promise.resolve(null)), [telephone]);
  const ouverte = !!telephone;
  return (
    <Feuille ouverte={ouverte} onFermer={onFermer} surtitre="Fiche client" titre={fiche?.nom ?? '…'}>
      {fiche ? <Contenu fiche={fiche} onFermer={onFermer} /> : fiche === null && <p className="text-sm text-muted">Ce client n'a plus de fiche.</p>}
    </Feuille>
  );
}

function Contenu({ fiche, onFermer }: { fiche: FicheClient; onFermer: () => void }) {
  const id = useId();
  const { notifier } = useRetours();
  const [notes, setNotes] = useState(fiche.notes ?? '');
  const [confirmer, setConfirmer] = useState(false);
  useEffect(() => setNotes(fiche.notes ?? ''), [fiche.telephone, fiche.notes]);
  const modifiees = notes.trim() !== (fiche.notes ?? '');

  const enregistrer = async () => {
    await services.clients.enregistrerNotes(fiche.telephone, notes);
    notifier({ type: 'valide', titre: 'Fiche mise à jour', texte: fiche.nom });
  };
  const exporter = () => {
    const nom = `client-${fiche.telephone}.json`;
    telecharger(nom, JSON.stringify(fiche, null, 2), 'application/json');
  };
  const supprimer = async () => {
    try {
      await services.clients.supprimer(fiche.telephone);
      notifier({ type: 'valide', titre: 'Client supprimé', texte: 'Ses réservations passées sont anonymisées.' });
      onFermer();
    } catch (e) {
      setConfirmer(false);
      notifier({ type: 'alerte', titre: 'Suppression impossible', texte: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        <Badge ton={fiche.visites > 0 ? 'conforme' : 'neutre'}>{pluriel(fiche.visites, 'visite')}</Badge>
        {fiche.noShows > 0 && <Badge ton="alerte">{pluriel(fiche.noShows, 'absence')}</Badge>}
        {fiche.prochaine && <Badge ton="marque">Revient {jourCourt(fiche.prochaine.jour)} à {fiche.prochaine.heure}</Badge>}
      </div>

      <div className="space-y-1.5 text-[0.9375rem]">
        <p className="flex items-center gap-2">
          <Phone className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="tabular">{telAffiche(fiche.telephone)}</span>
        </p>
        {fiche.email && (
          <p className="flex min-w-0 items-center gap-2">
            <Mail className="size-4 shrink-0 text-muted" aria-hidden />
            <span className="truncate">{fiche.email}</span>
          </p>
        )}
        {fiche.email && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="text-sm text-muted">
              {fiche.consentementLe
                ? `Accepte nos nouvelles par e-mail (depuis le ${dateCourte(fiche.consentementLe)}).`
                : fiche.retraitLe
                  ? `A retiré son accord le ${dateCourte(fiche.retraitLe)}.`
                  : 'N’a pas accepté nos nouvelles par e-mail.'}
            </p>
            {fiche.consentementLe && (
              <Bouton
                variante="fantome"
                taille="s"
                onClick={() =>
                  void services.clients.retirerConsentement(fiche.telephone).then(() => notifier({ type: 'valide', titre: 'Accord retiré', texte: `${fiche.nom} ne recevra plus nos nouvelles.` }))
                }
              >
                Retirer son accord
              </Bouton>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${id}-notes`} className="block text-[0.8125rem] font-semibold text-muted">Allergies, préférences</label>
        <textarea
          id={`${id}-notes`}
          rows={2}
          maxLength={300}
          value={notes}
          placeholder="Allergie fruits à coque, table au calme…"
          onChange={(e) => setNotes(e.target.value)}
          className={cn(champ, 'h-auto py-2.5 placeholder:font-normal placeholder:text-muted/70')}
        />
        {modifiees && (
          <Bouton taille="m" onClick={() => void enregistrer()}>
            Enregistrer
          </Bouton>
        )}
      </div>

      <section className="space-y-2">
        <h3 className="text-[0.8125rem] font-semibold text-muted">Historique</h3>
        <ul className="divide-y divide-line rounded-card ring-1 ring-inset ring-line">
          {fiche.reservations.slice(0, 12).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <span className="tabular">
                {jourCourt(r.jour)} · {r.heure} · {r.personnes} pers.
              </span>
              <Badge ton={STATUT[r.statut]?.ton ?? 'neutre'}>{STATUT[r.statut]?.label ?? r.statut}</Badge>
            </li>
          ))}
        </ul>
        {fiche.reservations.length > 12 && <p className="text-xs text-muted">… et {fiche.reservations.length - 12} plus anciennes.</p>}
      </section>

      <div className="flex flex-col gap-2 pt-1">
        <a href={`tel:${fiche.telephone}`} className={classesBouton({ variante: 'secondaire', taille: 'l', plein: true })}>
          <Phone className="size-5" aria-hidden />
          Appeler
        </a>
        <Bouton variante="fantome" taille="l" plein icone={<Download className="size-5" aria-hidden />} onClick={exporter}>
          Exporter ses données
        </Bouton>
        {confirmer ? (
          <div className="space-y-2 rounded-field bg-brique-soft p-3">
            <p className="text-sm font-medium text-brique">Ses réservations passées seront anonymisées et ses notes effacées. C'est définitif.</p>
            <div className="flex gap-2">
              <Bouton variante="secondaire" taille="l" className="flex-1" onClick={() => setConfirmer(false)}>
                Garder
              </Bouton>
              <Bouton variante="danger" taille="l" className="flex-1" onClick={() => void supprimer()}>
                Supprimer
              </Bouton>
            </div>
          </div>
        ) : (
          <Bouton variante="danger" taille="l" plein icone={<Trash2 className="size-5" aria-hidden />} onClick={() => setConfirmer(true)}>
            Supprimer ce client
          </Bouton>
        )}
      </div>
    </div>
  );
}
