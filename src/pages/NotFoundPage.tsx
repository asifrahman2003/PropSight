import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

export const NotFoundPage = () => {
  return (
    <section className="rounded-[8px] border border-dashed border-white/20 bg-black p-12 text-center">
      <h1 className="font-heading text-3xl font-semibold text-white">Page not found</h1>
      <p className="mt-2 text-sm text-zinc-500">
        The page you requested does not exist.
      </p>
      <Link
        to="/"
        className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to home
      </Link>
    </section>
  )
}
