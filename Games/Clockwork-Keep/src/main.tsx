import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

import { presentGame } from '@clubhouse/shared/flagship';

presentGame('12', '發條守城', '午夜鐘樓');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
