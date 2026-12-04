/**
 * File: src/pages/NotFoundPage.tsx
 * Author: Asifur Rahman
 * Purpose: Page shown for unknown addresses.
 */

import { ButtonLink } from '../components/ui/primitives'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export const NotFoundPage = () => {
  useDocumentTitle('Page not found')

  return (
    <section className="flex flex-col items-start gap-5 border border-ps-ink bg-ps-surface p-8 md:p-12">
      <span className="ps-eyebrow">Error · 404</span>
      <h1 className="text-[38px] font-semibold leading-none tracking-[-0.04em] md:text-[56px]">Page not found</h1>
      <p className="text-[17px] text-ps-ink-2">The page you asked for doesn’t exist. It may have moved.</p>
      <div className="flex flex-wrap gap-2.5">
        <ButtonLink to="/" variant="dark">
          Go to home page
        </ButtonLink>
        <ButtonLink to="/explore">Explore markets</ButtonLink>
      </div>
    </section>
  )
}
