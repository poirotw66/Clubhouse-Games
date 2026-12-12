import { gameOutput } from '@clubhouse/shared/mix';
import { configureBaseballOutput } from './game/baseballAudio';
import { presentGame } from '@clubhouse/shared/flagship';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

presentGame('20', '棒球人生', '逆轉九局');
configureBaseballOutput(gameOutput);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
