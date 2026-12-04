/**
 * File: src/components/ui/StableLabel.tsx
 * Author: Asifur Rahman
 * Purpose: Button label that keeps a fixed width when its text changes.
 */

/**
 * Shows one of two labels in the space of the longer one, so a button that
 * switches "Copy link" -> "Link copied" never changes width.
 */
export function StableLabel({ active, idle, done }: { active: boolean; idle: string; done: string }) {
  return (
    <span className="inline-grid">
      <span aria-hidden={active} className={`col-start-1 row-start-1 ${active ? 'invisible' : ''}`}>
        {idle}
      </span>
      <span aria-hidden={!active} className={`col-start-1 row-start-1 ${active ? '' : 'invisible'}`}>
        {done}
      </span>
    </span>
  )
}
