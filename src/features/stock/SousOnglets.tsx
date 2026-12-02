import { useLocation, useNavigate } from 'react-router';
import { Segmente } from '@/design/ui';

const ONGLETS = [
  { valeur: '/stock', label: 'Produits' },
  { valeur: '/stock/couts', label: 'Coût matière' },
  { valeur: '/stock/commande', label: 'Commande suggérée' },
  { valeur: '/stock/pertes', label: 'Pertes' },
];

/** Sous-navigation du module Stock : évite d'ajouter des entrées à la barre du bas. */
export function SousOngletsStock() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const actif = ONGLETS.find((o) => o.valeur !== '/stock' && pathname.startsWith(o.valeur))?.valeur ?? '/stock';
  return <Segmente label="Sections du stock" valeur={actif} onChange={(v) => navigate(v)} options={ONGLETS} />;
}
