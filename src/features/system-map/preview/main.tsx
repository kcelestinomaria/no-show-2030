import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../styles/tokens.css';
import '../../../styles/base.css';
import { MapPreview } from './MapPreview';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MapPreview />
  </StrictMode>,
);
