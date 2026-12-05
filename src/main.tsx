/**
 * File: src/main.tsx
 * Author: Asifur Rahman
 * Purpose: Browser entry point: starts stale-build recovery, wakes the API and renders the app.
 */

import { Analytics } from '@vercel/analytics/react'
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
    {/* Vercel Web Analytics: cookieless page-view counts. It only sends data
        on the deployed site, and follows route changes on its own. */}
    <Analytics />
  </StrictMode>,
)
