import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './components/ui/ui.css';
import './pages/pages.css';
import { App } from './app/App';
import { installPwa } from './app/pwa';
import { installTypingTapGuard } from './app/typingTapGuard';

installTypingTapGuard();
installPwa();

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
