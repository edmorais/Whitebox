import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installInput } from './controls/input';
import './state/structure';
import { startPersistence } from './state/persist';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/fraunces/500.css';
import './ui/styles.css';

installInput();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void startPersistence();
