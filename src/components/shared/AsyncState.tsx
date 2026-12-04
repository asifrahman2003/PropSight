import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'

type LoadingStateProps = {
  label?: string
}

export const LoadingState = ({ label = 'Loading market data...' }: LoadingStateProps) => {
  return (
    <div className="flex min-h-36 items-center justify-center border border-white/10 bg-black p-5 text-sm text-zinc-500 sm:min-h-44 sm:p-8">
      <span className="inline-flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-zinc-300" />
        {label}
      </span>
    </div>
  )
}

type ErrorStateProps = {
  title?: string
  message: string
  onRetry?: () => void
}

export const ErrorState = ({
  title = 'Data request failed',
  message,
  onRetry,
}: ErrorStateProps) => {
  return (
    <div className="border border-red-400/25 bg-red-950/15 p-4 text-sm sm:p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
        <div>
          <p className="font-medium text-red-100">{title}</p>
          <p className="mt-1 leading-relaxed text-red-200/70">{message}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-[6px] border border-red-300/30 px-3 text-xs font-medium text-red-100 transition hover:bg-red-300 hover:text-black"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
