import { motion } from 'framer-motion'

const dot = {
  initial: { opacity: 0.2, y: 0 },
  animate: { opacity: 1, y: -5 },
}

export const PageLoader = () => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-black">
      <motion.div
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="flex flex-col items-center gap-4"
      >
        {/* Logo mark */}
        <motion.span
          animate={{ opacity: [1, 0.5, 1] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="h-0 w-0 border-b-28 border-l-16 border-r-16 border-b-white border-l-transparent border-r-transparent"
        />

        {/* Wordmark */}
        <p className="font-heading text-xl font-semibold tracking-tight text-white">
          PropSight
        </p>
      </motion.div>

      {/* Animated dots */}
      <div className="flex items-center gap-2">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            variants={dot}
            initial="initial"
            animate="animate"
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
