/** Vue « Clients » de l'onglet Réservations : recherche, fiches, export des contacts qui ont accepté les nouvelles. */
import { useState } from 'react';
import { Download, Search, Users } from 'lucide-react';
import { csvContacts } from '@/data/clients';
import { services } from '@/data/services';
import { useData } from '@/data/useData';
import { Badge, Bouton, cn, Ligne, Squelette, Vide } from '@/design/ui';
import { champ } from './champs';
import { FicheClientFeuille, pluriel, telAffiche, telecharger } from './FicheClient';

const sansAccents = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function ClientsVue() {
  const { data: fiches } = useData(() => services.clients.tous(), []);
  const [recherche, setRecherche] = useState('');
  const [ouverte, setOuverte] = useState<string | null>(null);

  const q = sansAccents(recherche.trim());
  const chiffres = recherche.replace(/\D/g, '');
  const visibles = (fiches ?? []).filter(
    (f) => !q || sansAccents(f.nom).includes(q) || (f.email ?? '').includes(q) || (chiffres.length >= 2 && f.telephone.includes(chiffres)),
  );
  const contacts = (fiches ?? []).filter((f) => f.email && f.consentementLe).length;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          aria-label="Rechercher un client"
          placeholder="Nom, téléphone ou e-mail"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className={cn(champ, 'pl-9 placeholder:font-normal placeholder:text-muted/70')}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 text-sm text-muted">
          {fiches ? `${pluriel(fiches.length, 'client')} · l'export ne contient que ceux qui ont accepté les nouvelles par e-mail.` : '…'}
        </p>
        <Bouton
          variante="secondaire"
          icone={<Download className="size-4" aria-hidden />}
          disabled={!contacts}
          onClick={() => fiches && telecharger(`contacts-nouvelles-${new Date().toISOString().slice(0, 10)}.csv`, '\uFEFF' + csvContacts(fiches), 'text/csv;charset=utf-8')}
        >
          Exporter {pluriel(contacts, 'contact')}
        </Bouton>
      </div>

      {!fiches && <Squelette className="h-64" />}
      {fiches && visibles.length === 0 && <Vide icone={<Users className="size-8" />} titre="Aucun client" texte={recherche ? 'Aucun client ne correspond à cette recherche.' : 'Les clients apparaissent dès leur première réservation.'} />}
      <ul className="space-y-2">
        {visibles.map((f) => (
          <li key={f.telephone}>
            <Ligne
              onClick={() => setOuverte(f.telephone)}
              titre={f.nom}
              detail={`${telAffiche(f.telephone)} · ${pluriel(f.visites, 'visite')}${f.notes ? ` · ${f.notes}` : ''}`}
              apres={
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {f.noShows > 0 && <Badge ton="alerte">{pluriel(f.noShows, 'no-show')}</Badge>}
                  {f.consentementLe && <Badge ton="marque">Nouvelles</Badge>}
                </span>
              }
            />
          </li>
        ))}
      </ul>
      <FicheClientFeuille telephone={ouverte} onFermer={() => setOuverte(null)} />
    </div>
  );
}
