import { animate } from 'animejs'
import { useEffect, useRef } from 'react'
import { useAnimationSettings } from '../../context/animation'
import type { MetricProvenance } from '../../types/market'
import { AnimatedMetricValue } from '../shared/AnimatedMetricValue'

const sourceDate = ({ source, observedAt }: MetricProvenance) => {
  if (!observedAt) return null

  const year = Number(observedAt.slice(0, 4))

  // ACS 1-year values describe one year; 5-year values a five-year window.
  if (source.includes('ACS 1-year')) return `${year}`
  if (source.includes('ACS')) return `${year - 4}-${year}`

  return new Date(`${observedAt.slice(0, 10)}T00:00:00`).toLocaleDateString(
    'en-US',
    { month: 'short', year: 'numeric' },
  )
}

type MetricCardProps = {
  label: string
  value: string
  trend?: string
  animatedValue?: number
  formatAnimatedValue?: (value: number) => string
  provenance?: MetricProvenance
}

export const MetricCard = ({
  label,
  value,
  trend,
  animatedValue,
  formatAnimatedValue,
  provenance,
}: MetricCardProps) => {
  const motion = useAnimationSettings()
  const cardRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const runCardAnimation = () => {
      if (
        !cardRef.current ||
        typeof animatedValue !== 'number' ||
        motion.reducedMotion
      ) {
        return
      }

      const animation = animate(cardRef.current, {
        scale: [0.985, 1],
        borderColor: ['rgba(255,255,255,0.24)', 'rgba(255,255,255,0.1)'],
        duration: motion.durations.reveal,
        ease: motion.easings.standard,
      })

      return () => {
        animation.revert()
      }
    }

    return runCardAnimation()
  }, [animatedValue, motion])

  const canAnimate =
    typeof animatedValue === 'number' && formatAnimatedValue !== undefined

  return (
    <article
      ref={cardRef}
      className="rounded-[8px] border border-white/10 bg-[#050505] p-4 md:p-5"
    >
      <p className="text-xs uppercase text-zinc-500">{label}</p>
      <p className="mt-2 font-heading text-2xl font-semibold text-white">
        {canAnimate ? (
          <AnimatedMetricValue
            value={animatedValue}
            formatter={formatAnimatedValue}
          />
        ) : (
          value
        )}
      </p>
      {trend ? <p className="mt-2 text-xs text-zinc-400">{trend}</p> : null}
      {provenance ? (
        <p
          className="mt-3 border-t border-white/5 pt-2 text-[11px] text-zinc-600"
          title={provenance.methodology}
        >
          Source: {provenance.source}
          {sourceDate(provenance) ? ` · ${sourceDate(provenance)}` : ''}
        </p>
      ) : null}
    </article>
  )
}
