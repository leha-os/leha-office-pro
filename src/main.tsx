// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import './ui/styles/tokens.css';
import './ui/styles/app.css';
import './ui/styles/launcher.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
