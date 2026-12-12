import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

import { presentGame } from '@clubhouse/shared/flagship';

presentGame('05', '黑白棋', '殘局謎題');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
