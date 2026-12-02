import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';

import '@fontsource/open-sauce-one/latin-700.css';
import '@fontsource-variable/dm-sans';
import '@fontsource/caveat/latin-500.css';
import './index.css';

import { AppShell } from './app/AppShell';
import { FournisseurRetours } from './pwa/Ticket';
import { AccueilPage } from './features/accueil/AccueilPage';
import { StockPage } from './features/stock/StockPage';
import { CoutsPage } from './features/stock/CoutsPage';
import { CommandePage } from './features/stock/CommandePage';
import { PertesPage } from './features/stock/PertesPage';
import { ReceptionPage } from './features/reception/ReceptionPage';
import { PlanningPage } from './features/planning/PlanningPage';
import { HaccpPage } from './features/haccp/HaccpPage';
import { ConnexionPage } from './features/connexion/ConnexionPage';
import { ChiffresPage } from './features/chiffres/ChiffresPage';
import { ReserverPage } from './features/reserver/ReserverPage';
import { ReservationsPage } from './features/reservations/ReservationsPage';
import { ServicePage } from './features/service/ServicePage';
import { TablePage } from './features/service/TablePage';
import { ProductionPage } from './features/service/ProductionPage';

/** « /demo-resto » sans barre finale : certains serveurs renvoient l'app ; on recharge vers le vrai fichier statique. */
function VersFauxSite() {
  useEffect(() => location.replace('/demo-resto/'), []);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FournisseurRetours>
      <BrowserRouter>
        <Routes>
          <Route path="connexion" element={<ConnexionPage />} />
          <Route path="reserver" element={<ReserverPage />} />
          <Route path="demo-resto" element={<VersFauxSite />} />
          <Route element={<AppShell />}>
            <Route index element={<AccueilPage />} />
            <Route path="stock" element={<StockPage />} />
            <Route path="stock/couts" element={<CoutsPage />} />
            <Route path="stock/commande" element={<CommandePage />} />
            <Route path="stock/pertes" element={<PertesPage />} />
            <Route path="reception" element={<ReceptionPage />} />
            <Route path="reception/:id" element={<ReceptionPage />} />
            <Route path="planning" element={<PlanningPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="haccp" element={<HaccpPage />} />
            <Route path="chiffres" element={<ChiffresPage />} />
            <Route path="service" element={<ServicePage />} />
            <Route path="service/:tableId" element={<TablePage />} />
            <Route path="bar" element={<ProductionPage poste="bar" />} />
            <Route path="cuisine" element={<ProductionPage poste="cuisine" />} />
            <Route path="*" element={<AccueilPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </FournisseurRetours>
  </StrictMode>,
);
