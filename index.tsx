import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { CardProvider } from './CardContext';
import { ARENA_TEXTURES } from './components/DuelCinematicOverlays';

if (typeof document !== 'undefined') {
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--ld-tex-stone', `url("${ARENA_TEXTURES.arenaTable}")`);
  rootStyle.setProperty('--ld-tex-marble-dark', `url("${ARENA_TEXTURES.darkMarble}")`);
  rootStyle.setProperty('--ld-tex-marble-light', `url("${ARENA_TEXTURES.lightMarble}")`);
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <CardProvider>
      <App />
    </CardProvider>
  </React.StrictMode>
);
