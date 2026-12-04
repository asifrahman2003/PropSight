import type { ReactNode } from 'react'

type SectionHeadingProps = {
  eyebrow?: string
  title: string
  description?: ReactNode
  align?: 'left' | 'center'
}

export const SectionHeading = ({
  eyebrow,
  title,
  description,
  align = 'left',
}: SectionHeadingProps) => {
  return (
    <div className={align === 'center' ? 'text-center' : ''}>
      {eyebrow ? (
        <p className="mb-3 text-xs font-medium uppercase text-zinc-500">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="break-words font-heading text-2xl font-semibold leading-tight text-zinc-100 md:text-3xl">
        {title}
      </h2>
      {description ? (
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400 md:text-base">
          {description}
        </p>
      ) : null}
    </div>
  )
}
