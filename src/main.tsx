import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register offline service worker only when served over http(s) (skip on file:// standalone HTML)
if (
  typeof window !== 'undefined' &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  registerSW({immediate: true});
}

createRoot(document.getElementById('root')!).render(<App />);
