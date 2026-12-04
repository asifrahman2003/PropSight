/**
 * File: src/components/layout/AppLayout.tsx
 * Author: Asifur Rahman
 * Purpose: Page frame: navbar, notices, the routed page, footer, search popup and scroll handling.
 */

import { useCallback, useEffect, useState } from 'react'
import { Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router-dom'
import { MarketCommandPalette } from '../market/MarketCommandPalette'
import { Container } from '../ui/primitives'
import { BackToTop } from './BackToTop'
import { Footer } from './Footer'
import { Navbar } from './Navbar'
import { ServerWakeNotice } from './ServerWakeNotice'

/** Routes with `handle: { fullBleed: true }` lay out their own full-width bands. */
type RouteHandle = { fullBleed?: boolean } | undefined

export const AppLayout = () => {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const openCommandPalette = useCallback(() => setCommandPaletteOpen(true), [])
  const closeCommandPalette = useCallback(() => setCommandPaletteOpen(false), [])
  const { pathname } = useLocation()
  const fullBleed = useMatches().some((match) => (match.handle as RouteHandle)?.fullBleed)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openCommandPalette()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openCommandPalette])

  return (
    <div className="ps-sans flex min-h-screen flex-col bg-ps-bg text-ps-ink">
      <a
        href="#main"
        className="ps-focus sr-only z-50 bg-ps-ink px-4 py-3 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Navbar onOpenSearch={openCommandPalette} />
      <ServerWakeNotice />
      {/* tabIndex lets "Back to top" and "Skip to content" move focus here. */}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {/* Keyed by path, so each page fades in when you navigate to it. */}
        <div key={pathname} className="ps-page-enter">
          {fullBleed ? (
            <Outlet />
          ) : (
            <Container className="pb-20 pt-10 md:pt-14">
              <Outlet />
            </Container>
          )}
        </div>
      </main>
      <Footer />
      <MarketCommandPalette open={commandPaletteOpen} onClose={closeCommandPalette} />
      <BackToTop />
      {/* New pages open at the top; Back and Forward return to where you were. */}
      <ScrollRestoration />
    </div>
  )
}
