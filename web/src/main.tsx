import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/chat.css';
import './styles/composer.css';
import './styles/cards.css';
import './styles/details.css';
import './styles/modals.css';
import './styles/viewer.css';
import './styles/voice.css';

// In the macOS desktop app the real window buttons sit over the sidebar; styles leave room and make the top draggable.
if (/Electron/i.test(navigator.userAgent) && /Mac/i.test(navigator.platform)) document.documentElement.classList.add('is-mac-app');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
