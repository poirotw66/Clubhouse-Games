import React from 'react';
import { createRoot } from 'react-dom/client';

async function openGame() {
  const root = createRoot(document.getElementById('root')!);
  if (new URLSearchParams(location.search).get('mode') === 'maze') {
    const [{ default: Maze }] = await Promise.all([import('./App'), import('./index.css')]);
    root.render(<React.StrictMode><Maze /></React.StrictMode>);
  } else {
    const { default: Campaign } = await import('./Campaign');
    root.render(<Campaign />);
  }
}

void openGame();
