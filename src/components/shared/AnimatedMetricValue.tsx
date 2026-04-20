import { animate } from 'animejs'
import { useEffect, useRef, useState } from 'react'
import { useAnimationSettings } from '../../context/animation'

type AnimatedMetricValueProps = {
  value: number
  formatter: (value: number) => string
}

export const AnimatedMetricValue = ({
  value,
  formatter,
}: AnimatedMetricValueProps) => {
  const motion = useAnimationSettings()
  const previousValueRef = useRef(value)
  const animatedStateRef = useRef({ value })
  const [displayValue, setDisplayValue] = useState(() => formatter(value))

  useEffect(() => {
    const runAnimation = () => {
      if (motion.reducedMotion) {
        previousValueRef.current = value
        animatedStateRef.current.value = value
        setDisplayValue(formatter(value))
        return
      }

      animatedStateRef.current.value = previousValueRef.current

      const runningAnimation = animate(animatedStateRef.current, {
        value,
        duration: motion.durations.metric,
        ease: motion.easings.standard,
        onUpdate: () => {
          setDisplayValue(formatter(animatedStateRef.current.value))
        },
        onComplete: () => {
          previousValueRef.current = value
          setDisplayValue(formatter(value))
        },
      })

      return () => {
        runningAnimation.revert()
      }
    }

    return runAnimation()
  }, [motion, formatter, value])

  return <>{displayValue}</>
}
