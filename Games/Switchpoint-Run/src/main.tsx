import { presentGame } from '@clubhouse/shared/flagship';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

presentGame('23', '岔道疾走', '裂谷特快');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
