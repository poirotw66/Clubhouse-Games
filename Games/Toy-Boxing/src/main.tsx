import { presentGame } from '@clubhouse/shared/flagship';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

presentGame('19', '玩具拳擊', '拳王生涯');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
