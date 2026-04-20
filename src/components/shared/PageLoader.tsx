import { motion } from 'framer-motion'
import { useAnimationSettings } from '../../context/animation'

const dot = {
  initial: { opacity: 0.2, y: 0 },
  animate: { opacity: 1, y: -5 },
}

export const PageLoader = () => {
  const { reducedMotion } = useAnimationSettings()

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-black">
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.85 }}
        animate={reducedMotion ? undefined : { opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="flex flex-col items-center gap-4"
      >
        <motion.span
          animate={reducedMotion ? undefined : { opacity: [1, 0.5, 1] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="h-0 w-0 border-b-[28px] border-l-[16px] border-r-[16px] border-b-white border-l-transparent border-r-transparent"
        />

        <p className="font-heading text-xl font-semibold text-white">
          PropSight
        </p>
      </motion.div>

      <div className="flex items-center gap-2">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            variants={dot}
            initial="initial"
            animate={reducedMotion ? 'initial' : 'animate'}
            transition={{
              duration: 0.5,
              repeat: Infinity,
              repeatType: 'reverse',
              ease: 'easeInOut',
              delay: i * 0.15,
            }}
            className="h-1.5 w-1.5 rounded-full bg-zinc-500"
          />
        ))}
      </div>
    </div>
  )
}
