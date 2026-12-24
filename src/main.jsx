import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './site.css';
import App from './App.jsx';
import { startAnalytics } from './analytics.js';

const root = document.getElementById('root');
const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);

if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);

startAnalytics();

// /clean opts into view transitions only so the hallway's door can fade it in. Leaving it,
// skip the transition: the other pages do not opt in, and Chrome would log the abort.
addEventListener('pageswap', (event) => event.viewTransition?.skipTransition());
