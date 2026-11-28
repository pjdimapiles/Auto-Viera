import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installStaticApiFallback} from './utils/staticApiFallback';

// Always install smart fallback:
// - When built with build:static (VITE_STATIC_EDITION=true), /api/* resolves instantly in browser storage.
// - When deployed to static web hosting (e.g., GoDaddy / GitHub Pages) via standard `npm run build`,
//   it automatically activates local fallback if no Node.js /api backend responds with JSON.
installStaticApiFallback(import.meta.env.VITE_STATIC_EDITION === 'true');

createRoot(document.getElementById('root')!).render(<App />);
