import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import GlossyIcon from './GlossyIcon';

/**
 * Oversized editorial headline with synchronized rotating action word,
 * glossy 3D-inspired icon, and smooth blur/scale/translate transitions.
 */
export default function AnimatedHeadline({
  activeState,
  reducedMotion = false,
  isPaused = false,
}) {
  const row1Variants = reducedMotion
    ? {
        initial: { opacity: 1 },
        animate: { opacity: 1 },
        exit: { opacity: 0, transition: { duration: 0.01 } },
      }
    : {
        initial: { opacity: 0, y: 20, scale: 0.95, filter: 'blur(8px)' },
        animate: {
          opacity: 1,
          y: 0,
          scale: 1,
          filter: 'blur(0px)',
          transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
        },
        exit: {
          opacity: 0,
          y: -14,
          scale: 0.96,
          filter: 'blur(6px)',
          transition: { duration: 0.2, ease: 'easeIn' },
        },
      };

  const suffixVariants = reducedMotion
    ? {
        initial: { opacity: 1 },
        animate: { opacity: 1 },
        exit: { opacity: 0, transition: { duration: 0.01 } },
      }
    : {
        initial: { opacity: 0, y: 12 },
        animate: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.4, delay: 0.04, ease: [0.22, 1, 0.36, 1] },
        },
        exit: {
          opacity: 0,
          y: -8,
          transition: { duration: 0.18, ease: 'easeIn' },
        },
      };

  return (
    <div className="w-full max-w-6xl mx-auto text-center">
      {/* Eyebrow pill synchronized with active state */}
      <div className="mb-5 sm:mb-7 flex justify-center min-h-[34px]">
        <AnimatePresence mode="wait">
          <motion.span
            key={activeState.id}
            initial={reducedMotion ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -5 }}
            transition={{ duration: 0.2 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold tracking-tight border backdrop-blur-md shadow-xs"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.72)',
              borderColor: activeState.softChipBorder,
              color: activeState.accentColor,
            }}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: activeState.accentColor }}
              aria-hidden="true"
            />
            {activeState.eyebrow}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* Main oversized headline */}
      <h1
        className="font-display font-extrabold tracking-[-0.045em] text-[#101114] select-none"
        style={{
          fontSize: 'clamp(3.15rem, 8.7vw, 8.4rem)',
          lineHeight: 0.96,
        }}
      >
        {/* Row 1: Glossy Icon + Rotating Primary Word */}
        <span className="block min-h-[1.08em] flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.span
              key={activeState.id}
              variants={row1Variants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="inline-flex items-center justify-center gap-3.5 sm:gap-5 md:gap-7"
            >
              <GlossyIcon
                state={activeState}
                reducedMotion={reducedMotion}
                isPaused={isPaused}
              />
              <span
                className="inline-block"
                style={{ color: activeState.accentColor }}
              >
                {activeState.word}
              </span>
            </motion.span>
          </AnimatePresence>
        </span>
        {' '}
        {/* Row 2: Contextual Phrase */}
        <span className="block min-h-[1.06em] mt-1 sm:mt-2 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.span
              key={`suffix-${activeState.id}`}
              variants={suffixVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="inline-block text-[#101114]"
            >
              {activeState.suffix}
            </motion.span>
          </AnimatePresence>
        </span>
      </h1>
    </div>
  );
}
