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
import { ReceptionPage } from './features/reception/ReceptionPage';
import { PlanningPage } from './features/planning/PlanningPage';
import { HaccpPage } from './features/haccp/HaccpPage';
import { ConnexionPage } from './features/connexion/ConnexionPage';
import { ChiffresPage } from './features/chiffres/ChiffresPage';
import { ReserverPage } from './features/reserver/ReserverPage';
import { ReservationsPage } from './features/reservations/ReservationsPage';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FournisseurRetours>
      <BrowserRouter>
        <Routes>
          <Route path="connexion" element={<ConnexionPage />} />
          <Route path="reserver" element={<ReserverPage />} />
          <Route element={<AppShell />}>
            <Route index element={<AccueilPage />} />
            <Route path="stock" element={<StockPage />} />
            <Route path="reception" element={<ReceptionPage />} />
            <Route path="reception/:id" element={<ReceptionPage />} />
            <Route path="planning" element={<PlanningPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="haccp" element={<HaccpPage />} />
            <Route path="chiffres" element={<ChiffresPage />} />
            <Route path="*" element={<AccueilPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </FournisseurRetours>
  </StrictMode>,
);
