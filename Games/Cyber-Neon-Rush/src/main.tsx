import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

import { presentGame } from '@clubhouse/shared/flagship';

presentGame('13', '霓虹疾馳', '天際追逐');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
