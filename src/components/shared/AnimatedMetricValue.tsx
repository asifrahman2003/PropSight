import { animate } from 'animejs'
import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../utils/motion'

type AnimatedMetricValueProps = {
  value: number
  formatter: (value: number) => string
}

export const AnimatedMetricValue = ({
  value,
  formatter,
}: AnimatedMetricValueProps) => {
  const previousValueRef = useRef(value)
  const animatedStateRef = useRef({ value })
  const [displayValue, setDisplayValue] = useState(() => formatter(value))

  useEffect(() => {
    const runAnimation = () => {
      if (prefersReducedMotion()) {
        previousValueRef.current = value
        animatedStateRef.current.value = value
        setDisplayValue(formatter(value))
        return
      }

      animatedStateRef.current.value = previousValueRef.current

      const animation = animate(animatedStateRef.current, {
        value,
        duration: 720,
        ease: 'out(3)',
        onUpdate: () => {
          setDisplayValue(formatter(animatedStateRef.current.value))
        },
        onComplete: () => {
          previousValueRef.current = value
          setDisplayValue(formatter(value))
        },
      })

      return () => {
        animation.revert()
      }
    }

    return runAnimation()
  }, [formatter, value])

  return <>{displayValue}</>
}
