import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installInput } from './controls/input';
import './state/structure';
import { startPersistence } from './state/persist';
import './ui/styles.css';

installInput();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void startPersistence();
