/**
 * File: src/components/shared/AsyncState.tsx
 * Author: Asifur Rahman
 * Purpose: Shared loading skeleton and error panel.
 */

import { AlertTriangle, RefreshCw } from 'lucide-react'

type LoadingStateProps = {
  label?: string
  /** Placeholder rows, so the box is roughly the size of what it stands in for. */
  rows?: number
}

/** A skeleton panel, labelled for screen readers. */
export const LoadingState = ({ label = 'Loading market data…', rows = 4 }: LoadingStateProps) => (
  <div role="status" aria-busy="true" className="border border-ps-ink bg-ps-surface">
    <div className="ps-mono flex items-center gap-2.5 border-b border-ps-ink px-5 py-3.5 text-xs uppercase tracking-[0.1em]">
      <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-ps-accent" />
      {label}
    </div>
    {Array.from({ length: rows }).map((_, index) => (
      <div
        key={index}
        aria-hidden="true"
        className={`flex items-center gap-6 px-5 py-4 ${index < rows - 1 ? 'border-b border-ps-line' : ''}`}
      >
        <span className="h-2.5 w-10 animate-pulse bg-ps-track" />
        <span className="h-2.5 animate-pulse bg-ps-track" style={{ width: `${55 - (index % 3) * 12}%` }} />
      </div>
    ))}
  </div>
)

type ErrorStateProps = {
  title?: string
  message: string
  onRetry?: () => void
}

export const ErrorState = ({ title = 'Data request failed', message, onRetry }: ErrorStateProps) => (
  <div role="alert" className="flex flex-wrap items-start justify-between gap-4 border border-ps-neg bg-ps-field p-5">
    <div className="flex items-start gap-3">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-ps-neg" aria-hidden="true" />
      <div>
        <p className="font-semibold text-ps-ink">{title}</p>
        <p className="mt-1 leading-relaxed text-ps-ink-2">{message}</p>
      </div>
    </div>
    {onRetry ? (
      <button
        type="button"
        onClick={onRetry}
        className="ps-focus inline-flex h-11 items-center gap-2 border border-ps-ink px-4 text-sm font-medium ps-sweep"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Retry
      </button>
    ) : null}
  </div>
)
