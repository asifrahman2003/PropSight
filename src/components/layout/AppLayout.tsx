import { useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Footer } from './Footer'
import { Navbar } from './Navbar'
import { MarketCommandPalette } from '../market/MarketCommandPalette'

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
      <main className="mx-auto min-h-[calc(100vh-129px)] w-full max-w-[1232px] border-x border-white/10 px-4 pb-14 pt-8 md:px-12 md:pt-10">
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
