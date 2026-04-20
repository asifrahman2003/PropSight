import { Outlet } from 'react-router-dom'
import { Footer } from './Footer'
import { Navbar } from './Navbar'

export const AppLayout = () => {
  return (
    <div className="grid-shell min-h-screen bg-black text-zinc-100">
      <Navbar />
      <main className="mx-auto min-h-[calc(100vh-129px)] w-full max-w-[1232px] border-x border-white/10 px-4 pb-14 pt-8 md:px-12 md:pt-10">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
