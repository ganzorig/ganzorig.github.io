import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/globals.css';
import { HolidayShowcase } from './HolidayShowcase';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HolidayShowcase />
  </StrictMode>
);
