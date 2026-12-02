import { StrictMode } from 'react';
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
import { ServicePage } from './features/service/ServicePage';
import { TablePage } from './features/service/TablePage';
import { ProductionPage } from './features/service/ProductionPage';
import { RecapPage } from './features/service/RecapPage';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FournisseurRetours>
      <BrowserRouter>
        <Routes>
          <Route path="connexion" element={<ConnexionPage />} />
          <Route element={<AppShell />}>
            <Route index element={<AccueilPage />} />
            <Route path="stock" element={<StockPage />} />
            <Route path="stock/couts" element={<CoutsPage />} />
            <Route path="stock/commande" element={<CommandePage />} />
            <Route path="stock/pertes" element={<PertesPage />} />
            <Route path="reception" element={<ReceptionPage />} />
            <Route path="reception/:id" element={<ReceptionPage />} />
            <Route path="planning" element={<PlanningPage />} />
            <Route path="haccp" element={<HaccpPage />} />
            <Route path="chiffres" element={<ChiffresPage />} />
            <Route path="service" element={<ServicePage />} />
            <Route path="service/recap" element={<RecapPage />} />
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
