import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

import { presentGame } from '@clubhouse/shared/flagship';

presentGame('07', '積木賽車', '風暴單圈');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
