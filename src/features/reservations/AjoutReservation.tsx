/** Feuille « Ajouter » : réservation prise au téléphone par l'équipe (règles assouplies). */
import { useEffect, useId, useState } from 'react';
import { AlertTriangle, UserCheck } from 'lucide-react';
import { doublonDe, normaliserTelephone, REGLES } from '@/data/reservations';
import { jourDe } from '@/data/rules';
import type { Heure, Jour, Reservation } from '@/data/schemas';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { Feuille } from '@/design/Feuille';
import { Bouton, Segmente } from '@/design/ui';
import { pluriel } from './FicheClient';
import { useRetours } from '@/pwa/Ticket';
import { champ, ChampPersonnes, ChampsCoordonnees, COORDONNEES_VIDES, GrilleCreneaux, type Coordonnees } from './champs';

const VIDE: Coordonnees = COORDONNEES_VIDES;

export function AjoutReservation({ ouverte, onFermer, jourInitial }: { ouverte: boolean; onFermer: () => void; jourInitial: Jour }) {
  const id = useId();
  const { notifier } = useRetours();
  const auj = jourDe(new Date());
  const [jour, setJour] = useState<Jour>(jourInitial);
  const [personnes, setPersonnes] = useState(2);
  const [heure, setHeure] = useState<Heure | null>(null);
  const [coord, setCoord] = useState<Coordonnees>(VIDE);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [origine, setOrigine] = useState<'telephone' | 'sur-place'>('telephone');
  const [doublon, setDoublon] = useState<Reservation | null>(null);

  // Chaque ouverture repart d'une feuille vierge, sur le jour affiché dans l'onglet.
  useEffect(() => {
    if (!ouverte) return;
    setJour(jourInitial < auj ? auj : jourInitial);
    setPersonnes(2);
    setHeure(null);
    setCoord(VIDE);
    setErreur('');
    setOrigine('telephone');
    setDoublon(null);
  }, [ouverte, jourInitial, auj]);
  // Un doublon signalé ne vaut que pour la saisie qui l'a déclenché.
  useEffect(() => setDoublon(null), [jour, heure, coord.telephone]);

  const { data: creneaux } = useData(() => services.reservations.disponibilites(jour, personnes, 'telephone'), [jour, personnes]);
  const choisi = creneaux?.find((c) => c.heure === heure);

  // Client connu ? On le propose dès que le numéro est complet ; c'est la personne au téléphone qui décide.
  const tel = normaliserTelephone(coord.telephone);
  const complet = tel.replace('+', '').length >= 10;
  const { data: connu } = useData(() => (complet ? services.clients.fiche(tel) : Promise.resolve(null)), [complet, tel]);
  const dejaRepris = !!connu && coord.nom.trim() === connu.nom && (!connu.email || coord.email.trim() === connu.email);
  const reprendre = () => connu && setCoord({ ...coord, nom: connu.nom, email: coord.email.trim() || connu.email || '' });

  const enregistrer = async (malgreDoublon = false) => {
    if (!heure || envoi) return;
    setEnvoi(true);
    setErreur('');
    try {
      const demande = { jour, heure, personnes, ...coord, origine };
      // Comme le logiciel Evolux-AI : un même numéro déjà réservé sur ce service, on prévient avant d'enregistrer.
      const deja = malgreDoublon ? null : doublonDe(demande, await services.reservations.duJour(jour));
      if (deja) {
        setDoublon(deja);
        return;
      }
      await services.reservations.reserver(demande);
      onFermer();
      notifier({ type: 'valide', titre: 'Réservation ajoutée', texte: `${coord.nom.trim()}, ${personnes} pers. à ${heure}` });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible, réessaie.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Feuille
      ouverte={ouverte}
      onFermer={onFermer}
      titre="Nouvelle réservation"
      surtitre={origine === 'telephone' ? 'Par téléphone' : 'Sur place'}
      pied={
        <div className="space-y-2">
          <p role="alert" className="min-h-5 text-sm font-medium text-brique">{erreur}</p>
          {doublon ? (
            <div className="space-y-2 rounded-field bg-orange-soft p-3">
              <p role="alert" className="text-sm font-medium text-ambre">
                Ce client a déjà une réservation à {doublon.heure} ({doublon.nom}, {doublon.personnes} pers.).
              </p>
              <div className="flex gap-2">
                <Bouton variante="secondaire" taille="l" className="flex-1" onClick={() => setDoublon(null)}>
                  Corriger
                </Bouton>
                <Bouton taille="l" className="flex-1" disabled={envoi} onClick={() => void enregistrer(true)}>
                  Enregistrer quand même
                </Bouton>
              </div>
            </div>
          ) : (
            <Bouton plein taille="l" disabled={!heure || !coord.nom.trim() || !coord.telephone.trim() || envoi} onClick={() => void enregistrer()}>
              {envoi ? 'Enregistrement…' : 'Enregistrer la réservation'}
            </Bouton>
          )}
        </div>
      }
    >
      <div className="space-y-5 pt-2">
        <Segmente<'telephone' | 'sur-place'>
          label="Source"
          valeur={origine}
          onChange={setOrigine}
          options={[
            { valeur: 'telephone', label: 'Téléphone' },
            { valeur: 'sur-place', label: 'Sur place' },
          ]}
        />
        <div className="space-y-1.5">
          <label htmlFor={`${id}-jour`} className="block text-[0.8125rem] font-semibold text-muted">Date</label>
          <input
            id={`${id}-jour`}
            type="date"
            min={auj}
            value={jour}
            onChange={(e) => {
              if (e.target.value) setJour(e.target.value);
              setHeure(null);
            }}
            className={champ}
          />
        </div>
        <ChampPersonnes valeur={personnes} onChange={setPersonnes} min={1} max={REGLES.personnesMaxTelephone} />
        <div className="space-y-1.5">
          <p className="block text-[0.8125rem] font-semibold text-muted">Heure</p>
          {creneaux && <GrilleCreneaux creneaux={creneaux} valeur={heure} onChange={setHeure} vide="Choisis une date à partir d'aujourd'hui." />}
          {choisi?.depasse && (
            <p className="flex items-start gap-2 rounded-field bg-orange-soft px-3 py-2.5 text-sm font-medium text-ambre">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              Le service passera à {choisi.couverts + personnes} / {choisi.capacite} couverts.
            </p>
          )}
        </div>
        <ChampsCoordonnees
          valeurs={coord}
          onChange={setCoord}
          notePlaceholder="Allergie, chaise haute, anniversaire…"
          consentementLabel="Le client accepte de recevoir nos nouvelles par e-mail."
          apresTelephone={
            connu && complet ? (
              <div className="flex items-start gap-3 rounded-field bg-prune-soft px-3 py-2.5 text-sm">
                <UserCheck className="mt-0.5 size-4 shrink-0 text-prune" aria-hidden />
                <p className="min-w-0 flex-1">
                  <span className="font-semibold">Client connu : {connu.nom}</span> · {pluriel(connu.visites, 'visite')}
                  {connu.noShows > 0 && <span className="font-medium text-brique"> · {pluriel(connu.noShows, 'absence')}</span>}
                  {connu.consentementLe && <span> · accepte déjà nos nouvelles</span>}
                  {connu.notes && <span className="block text-craie">« {connu.notes} »</span>}
                </p>
                {!dejaRepris && (
                  <Bouton taille="s" variante="secondaire" onClick={reprendre}>
                    Utiliser
                  </Bouton>
                )}
              </div>
            ) : undefined
          }
        />
      </div>
    </Feuille>
  );
}
