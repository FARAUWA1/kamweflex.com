import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminOnlyShell } from './components/AdminOnlyShell';
import './index.css';

(window as unknown as { __KAMWEFLEX_ADMIN_ONLY__?: boolean }).__KAMWEFLEX_ADMIN_ONLY__ = true;

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <AdminOnlyShell />
    </StrictMode>
  );
}
