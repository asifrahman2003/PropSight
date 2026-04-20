import { animate } from 'animejs'
import { useEffect, useRef } from 'react'
import { useAnimationSettings } from '../../context/animation'
import { AnimatedMetricValue } from '../shared/AnimatedMetricValue'

type MetricCardProps = {
  label: string
  value: string
  trend?: string
  animatedValue?: number
  formatAnimatedValue?: (value: number) => string
}

export const MetricCard = ({
  label,
  value,
  trend,
  animatedValue,
  formatAnimatedValue,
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
    </article>
  )
}
