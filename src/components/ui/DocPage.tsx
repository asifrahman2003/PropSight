/**
 * File: src/components/ui/DocPage.tsx
 * Author: Asifur Rahman
 * Purpose: Template for document pages (Data sources, Methodology, Privacy, Terms).
 */

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useAnimationSettings } from '../../context/animation'

export type DocSection = { id: string; title: string; content: ReactNode }

/**
 * The template shared by Data sources, Methodology, Privacy and Terms:
 * header, a numbered "On this page" list that follows the reader, and prose.
 */
export function DocPage({
  eyebrow,
  title,
  lede,
  updated,
  sections,
}: {
  eyebrow: string
  title: string
  lede?: ReactNode
  /** "Last updated" line, e.g. a date or "Data refreshed Dec 4, 2026". */
  updated?: string
  sections: DocSection[]
}) {
  const [active, setActive] = useState(sections[0]?.id)
  const jumping = useRef(false)

  // Highlight the section nearest the top of the screen. (Keyed by the ids, so
  // a re-render with a new sections array doesn't rebuild the observer.)
  const ids = sections.map((section) => section.id).join('|')
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        // While a link click is gliding the page, the clicked section stays
        // highlighted instead of each section the scroll passes.
        if (visible[0] && !jumping.current) setActive(visible[0].target.id)
      },
      { rootMargin: '-120px 0px -60% 0px' },
    )
    ids.split('|').forEach((id) => {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    })
    return () => observer.disconnect()
  }, [ids])

  const motion = useAnimationSettings()

  // Glide to the section instead of jumping (instant when the visitor prefers
  // reduced motion). The section's scroll-margin keeps it clear of the navbar.
  const goTo = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id)
    if (!target || event.metaKey || event.ctrlKey || event.shiftKey) return

    event.preventDefault()
    // Pause the highlight tracker until the scroll settles. "scrollend" is the
    // usual signal, plus a short grace period because the tracker reports a
    // frame or two after the scroll stops. The long timer covers browsers
    // without "scrollend" and clicks that don't scroll at all.
    jumping.current = true
    const release = () => {
      window.setTimeout(() => {
        jumping.current = false
      }, 150)
    }
    window.addEventListener('scrollend', release, { once: true })
    window.setTimeout(release, 1500)
    target.scrollIntoView({ behavior: motion.reducedMotion ? 'auto' : 'smooth', block: 'start' })
    setActive(id)
    // Keep the address shareable (#section) without adding a history entry;
    // passing the current state along keeps React Router's bookkeeping intact.
    window.history.replaceState(window.history.state, '', `#${id}`)
  }

  return (
    <div className="flex flex-col gap-10">
      <header className="flex max-w-[820px] flex-col gap-3 border-b border-ps-ink pb-8 xl:max-w-[1000px]">
        <span className="ps-eyebrow">{eyebrow}</span>
        <h1 className="text-[38px] font-semibold leading-none tracking-[-0.04em] md:text-[56px]">{title}</h1>
        {lede ? <p className="text-[17px] leading-normal text-ps-ink-2">{lede}</p> : null}
        {updated ? <p className="ps-mono text-xs uppercase tracking-[0.08em] text-ps-muted">{updated}</p> : null}
      </header>

      <div className="flex flex-col gap-10 lg:flex-row">
        <nav aria-label="On this page" className="lg:w-[280px] lg:shrink-0">
          <div className="lg:sticky lg:top-[120px]">
            <p className="ps-eyebrow mb-3 text-[11px]">On this page</p>
            <ol className="flex flex-col border-l border-ps-line">
              {sections.map((section, index) => {
                const current = section.id === active
                return (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      onClick={(event) => goTo(event, section.id)}
                      aria-current={current ? 'location' : undefined}
                      className={`ps-focus -ml-px flex gap-3 border-l-2 py-1.5 pl-3 text-sm ${
                        current ? 'border-ps-accent font-semibold text-ps-ink' : 'border-transparent text-ps-ink-2 hover:text-ps-ink'
                      }`}
                    >
                      <span className="ps-mono text-xs leading-5 text-ps-muted">{String(index + 1).padStart(2, '0')}</span>
                      {/* An invisible bold copy reserves the bold width, so
                          highlighting an item never makes it wrap or shift. */}
                      <span className="inline-grid">
                        <span className="col-start-1 row-start-1">{section.title}</span>
                        <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                          {section.title}
                        </span>
                      </span>
                    </a>
                  </li>
                )
              })}
            </ol>
          </div>
        </nav>

        <div className="min-w-0 flex-1">
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} className="scroll-mt-[120px] border-b border-ps-line py-8 first:pt-0 last:border-b-0">
              <h2 className="mb-4 flex items-baseline gap-3 text-[26px] font-semibold tracking-[-0.02em]">
                <span className="ps-mono text-sm font-normal text-ps-muted">{String(index + 1).padStart(2, '0')}</span>
                {section.title}
              </h2>
              <Prose>{section.content}</Prose>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Body text for documents, max 68 characters wide. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-[68ch] text-[17px] leading-relaxed text-ps-ink-2 [&_a]:underline [&_a]:underline-offset-4 [&_li]:mb-2 [&_p]:mb-4 [&_strong]:font-semibold [&_strong]:text-ps-ink [&_ul]:mb-4 [&_ul]:list-[square] [&_ul]:pl-5">
      {children}
    </div>
  )
}

/** A formula with a worked example, in a mono panel. */
export function Formula({ label, formula, example }: { label: string; formula: string; example?: string }) {
  return (
    <div className="mb-5 max-w-none border border-ps-ink bg-ps-surface">
      <div className="ps-mono border-b border-ps-ink px-4 py-2.5 text-[11px] uppercase tracking-[0.12em] text-ps-muted">{label}</div>
      <div className="ps-mono px-4 py-3 text-[15px] text-ps-ink">{formula}</div>
      {example ? <div className="ps-mono border-t border-ps-line px-4 py-2.5 text-[13px] text-ps-ink-2">e.g. {example}</div> : null}
    </div>
  )
}

/** A bordered note box. */
export function Note({ children }: { children: ReactNode }) {
  return <div className="mb-4 border border-ps-ink bg-ps-field px-4 py-3 text-[15px] leading-relaxed text-ps-ink-2">{children}</div>
}
