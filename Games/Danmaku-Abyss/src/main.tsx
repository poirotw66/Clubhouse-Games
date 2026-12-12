import { presentGame } from '@clubhouse/shared/flagship';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

presentGame('22', '彈幕深淵', '星蝕三相');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
