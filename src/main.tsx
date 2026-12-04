/**
 * File: src/main.tsx
 * Author: Asifur Rahman
 * Purpose: Browser entry point: starts stale-build recovery, wakes the API and renders the app.
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { wakeApiServer } from './services/apiClient'
import { installStaleBuildRecovery } from './utils/staleBuild'

installStaleBuildRecovery()
wakeApiServer()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
