import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

import { presentGame } from '@clubhouse/shared/flagship';

presentGame('08', '蛇窟迴廊', '月蝕秘境');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
