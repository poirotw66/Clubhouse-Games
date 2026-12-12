import { presentGame } from '@clubhouse/shared/flagship';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

presentGame('21', '球團王朝', '冬季交易會');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
