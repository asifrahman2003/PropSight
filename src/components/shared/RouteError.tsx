/**
 * File: src/components/shared/RouteError.tsx
 * Author: Asifur Rahman
 * Purpose: Error page for failed routes, including recovery after a new deploy.
 */

import { RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { isStaleBuildError, reloadForNewVersion } from '../../utils/staleBuild'
import { Logo } from '../layout/Navbar'

/** Shown instead of React Router's developer error screen. */
export const RouteError = () => {
  const error = useRouteError()
  const staleBuild = isStaleBuildError(error)

  useEffect(() => {
    if (staleBuild) reloadForNewVersion()
  }, [staleBuild])

  const notFound = isRouteErrorResponse(error) && error.status === 404

  return (
    <div className="ps-sans grid min-h-screen place-items-center bg-ps-bg px-6 text-ps-ink">
      <div className="w-full max-w-md border border-ps-ink bg-ps-surface">
        <div className="ps-mono flex items-center justify-between border-b border-ps-ink px-5 py-3.5 text-xs uppercase tracking-[0.12em]">
          <a href="/" className="ps-focus flex items-center gap-2 normal-case tracking-normal">
            <Logo />
            <span className="ps-sans text-base font-semibold">PropSight</span>
          </a>
          <span>{staleBuild ? 'Update' : notFound ? '404' : 'Error'}</span>
        </div>
        <div className="flex flex-col gap-3 p-6">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">
            {staleBuild ? 'PropSight was just updated' : notFound ? 'Page not found' : 'Something went wrong'}
          </h1>
          <p className="leading-relaxed text-ps-ink-2">
            {staleBuild
              ? 'A newer version was released while this tab was open. Reload to get it.'
              : notFound
                ? "This page doesn't exist."
                : 'An unexpected error stopped this page. Reloading usually fixes it.'}
          </p>
        </div>
        <div className="flex border-t border-ps-ink">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ps-focus flex h-[52px] flex-1 items-center justify-center gap-2 border-r border-ps-ink bg-ps-accent font-semibold text-ps-ink ps-sweep-accent"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Reload
          </button>
          <a href="/" className="ps-focus flex h-[52px] flex-1 items-center justify-center font-medium ps-sweep">
            Go to home page
          </a>
        </div>
      </div>
    </div>
  )
}
