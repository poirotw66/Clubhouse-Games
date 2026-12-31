import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

import { presentGame } from '@clubhouse/shared/flagship';

const rootStyle = document.documentElement.style;
rootStyle.setProperty('--tetris-menu-bg', `url("${new URL('menu-bg.jpg', document.baseURI).href}")`);
rootStyle.setProperty('--tetris-well-bg', `url("${new URL('well-bg.jpg', document.baseURI).href}")`);

presentGame('06', '俄羅斯方塊', '星軌全消');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
