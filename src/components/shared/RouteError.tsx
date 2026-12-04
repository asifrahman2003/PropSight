import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { isStaleBuildError, reloadForNewVersion } from '../../utils/staleBuild'

/** Shown instead of React Router's developer error screen. */
export const RouteError = () => {
  const error = useRouteError()
  const staleBuild = isStaleBuildError(error)

  useEffect(() => {
    if (staleBuild) reloadForNewVersion()
  }, [staleBuild])

  const notFound = isRouteErrorResponse(error) && error.status === 404

  return (
    <div className="grid min-h-screen place-items-center bg-black px-6 text-zinc-100">
      <div className="w-full max-w-md border border-white/10 p-6 sm:p-8">
        <a href="/" className="inline-flex items-center gap-2 text-white">
          <span className="h-0 w-0 border-b-18 border-l-10 border-r-10 border-b-white border-l-transparent border-r-transparent" />
          <span className="font-heading text-lg font-semibold">PropSight</span>
        </a>
        <div className="mt-6 flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <h1 className="font-heading text-lg font-semibold text-white">
              {staleBuild
                ? 'PropSight was just updated'
                : notFound
                  ? 'Page not found'
                  : 'Something went wrong'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              {staleBuild
                ? 'A newer version was released while this tab was open. Reload to get it.'
                : notFound
                  ? "This page doesn't exist."
                  : 'An unexpected error stopped this page. Reloading usually fixes it.'}
            </p>
          </div>
        </div>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-10 items-center gap-2 rounded-[6px] bg-white px-4 text-sm font-semibold text-black transition hover:bg-zinc-200"
          >
            <RefreshCw className="h-4 w-4" />
            Reload
          </button>
          <a
            href="/"
            className="inline-flex h-10 items-center rounded-[6px] border border-white/15 px-4 text-sm text-zinc-300 transition hover:border-white/30 hover:text-white"
          >
            Go to home page
          </a>
        </div>
      </div>
    </div>
  )
}
