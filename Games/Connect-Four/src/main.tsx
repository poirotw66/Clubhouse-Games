import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

import { presentGame } from '@clubhouse/shared/flagship';

presentGame('17', '四子棋', '極光競技場');
createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>
);
