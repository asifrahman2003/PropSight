/**
 * File: src/components/shared/PageLoader.tsx
 * Author: Asifur Rahman
 * Purpose: Placeholder shown while a page's code loads.
 */

/**
 * Shown while a page's code loads: a placeholder of a page header and a panel,
 * in the same shapes the page will fill, so nothing jumps when it arrives.
 */
import { Container } from '../ui/primitives'

/** `padded` adds the page margins, for full-width routes such as the home page. */
export const PageLoader = ({ padded = false }: { padded?: boolean }) => {
  const body = (
  <div role="status" aria-label="Loading page" className="flex min-h-[60vh] flex-col gap-7">
    <div aria-hidden="true" className="flex flex-col gap-3">
      <div className="h-3 w-32 animate-pulse bg-ps-track" />
      <div className="h-10 w-3/4 max-w-[560px] animate-pulse bg-ps-track md:h-14" />
      <div className="h-4 w-full max-w-[640px] animate-pulse bg-ps-track/70" />
      <div className="h-4 w-2/3 max-w-[460px] animate-pulse bg-ps-track/70" />
    </div>
    <div aria-hidden="true" className="h-64 animate-pulse border border-ps-line-strong bg-ps-surface" />
  </div>
  )

  return padded ? <Container className="pb-20 pt-14 md:pt-20">{body}</Container> : body
}
