import { useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Footer } from './Footer'
import { Navbar } from './Navbar'
import { MarketCommandPalette } from '../market/MarketCommandPalette'
import { ServerWakeNotice } from './ServerWakeNotice'

export const AppLayout = () => {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const openCommandPalette = useCallback(() => setCommandPaletteOpen(true), [])
  const closeCommandPalette = useCallback(() => setCommandPaletteOpen(false), [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isSearchShortcut =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'

      if (isSearchShortcut) {
        event.preventDefault()
        openCommandPalette()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [openCommandPalette])

  return (
    <div className="grid-shell min-h-screen bg-black text-zinc-100">
      <Navbar onOpenCommandPalette={openCommandPalette} />
      <ServerWakeNotice />
      <main className="mx-auto min-h-[calc(100vh-65px)] w-full min-w-0 max-w-[1232px] px-4 pb-28 pt-6 sm:border-x sm:border-white/10 sm:px-6 md:px-8 md:pt-8 lg:px-12 lg:pb-14 lg:pt-10">
        <Outlet />
      </main>
      <Footer />
      <MarketCommandPalette
        open={commandPaletteOpen}
        onClose={closeCommandPalette}
      />
    </div>
  )
}
