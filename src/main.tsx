import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

type SafeActivityWindow = Window & {
  __kfxIsActivelyPlayingOrEditing?: () => boolean;
};

if (typeof window !== 'undefined') {
  // Guard active Kamweflex SPA sessions so Android WebView background checks never interrupt
  // music/video playback, navigation state, or open rooms mid-session (fresh publishes load on cold start).
  (window as SafeActivityWindow).__kfxIsActivelyPlayingOrEditing = () => true;

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .catch(() => {
          // Service worker registration is non-blocking
        });
    });
  }
}
