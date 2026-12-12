import React from 'react';
import { motion } from 'framer-motion';

/**
 * Glossy 3D-inspired SVG visual icons matched to each hero state theme.
 */
export default function GlossyIcon({ state, reducedMotion = false, isPaused = false }) {
  const { id, iconColors } = state;

  const popVariants = reducedMotion
    ? {
        initial: { opacity: 1, scale: 1 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, scale: 0.72, y: 14, rotate: -6 },
        animate: {
          opacity: 1,
          scale: 1,
          y: 0,
          rotate: 0,
          transition: { duration: 0.52, ease: [0.22, 1, 0.36, 1] },
        },
        exit: {
          opacity: 0,
          scale: 0.84,
          y: -10,
          transition: { duration: 0.25, ease: 'easeIn' },
        },
      };

  return (
    <motion.div
      variants={popVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className={`relative inline-flex items-center justify-center shrink-0 ${
        !reducedMotion && !isPaused ? 'animate-gentle-float' : ''
      }`}
      aria-hidden="true"
    >
      {/* Ambient soft glow behind glossy badge */}
      <span
        className="absolute inset-1 rounded-full blur-xl opacity-65"
        style={{ background: iconColors.glow }}
      />

      <span className="relative flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-[26px] border border-white/80 shadow-[0_18px_38px_rgba(16,17,20,0.14),inset_0_2px_6px_rgba(255,255,255,0.9)] backdrop-blur-md"
        style={{
          background: `linear-gradient(145deg, rgba(255,255,255,0.92) 0%, ${iconColors.glassTint} 100%)`,
        }}
      >
        {/* Top specular glass sheen */}
        <span
          className="absolute inset-x-2 top-1.5 h-1/3 rounded-t-[20px] pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 100%)',
          }}
        />

        {id === 'analyze' && (
          <svg className="relative w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12" viewBox="0 0 48 48" fill="none">
            <defs>
              <linearGradient id="icon-analyze-grad" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={iconColors.primary} />
                <stop offset="100%" stopColor={iconColors.secondary} />
              </linearGradient>
            </defs>
            {/* Document card */}
            <rect x="9" y="7" width="24" height="32" rx="6" fill="url(#icon-analyze-grad)" />
            <rect x="10.5" y="8.5" width="21" height="29" rx="4.5" stroke="rgba(255,255,255,0.38)" strokeWidth="1.2" />
            <path d="M15 16H27M15 22H24M15 28H21" stroke="white" strokeWidth="2.3" strokeLinecap="round" opacity="0.9" />
            {/* AI neural spark badge */}
            <circle cx="33" cy="31" r="9.5" fill="#101114" stroke="white" strokeWidth="2" />
            <path
              d="M33 26.2L34.3 29.7L37.8 31L34.3 32.3L33 35.8L31.7 32.3L28.2 31L31.7 29.7L33 26.2Z"
              fill="#93C5FD"
            />
          </svg>
        )}

        {id === 'build' && (
          <svg className="relative w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12" viewBox="0 0 48 48" fill="none">
            <defs>
              <linearGradient id="icon-build-grad" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={iconColors.primary} />
                <stop offset="100%" stopColor={iconColors.secondary} />
              </linearGradient>
            </defs>
            {/* Back layered card */}
            <rect x="13" y="6" width="25" height="31" rx="6" fill="rgba(224,109,43,0.28)" />
            {/* Main glossy resume sheet */}
            <rect x="9" y="10" width="25" height="32" rx="6" fill="url(#icon-build-grad)" />
            <rect x="10.5" y="11.5" width="22" height="29" rx="4.5" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
            <circle cx="17" cy="18.5" r="3.2" fill="white" fillOpacity="0.92" />
            <path d="M22.5 17.5H28.5M22.5 21H27" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.88" />
            <rect x="14" y="25.5" width="15" height="3.2" rx="1.6" fill="white" fillOpacity="0.85" />
            <rect x="14" y="31" width="11" height="3.2" rx="1.6" fill="white" fillOpacity="0.6" />
            {/* Precision stylus accent */}
            <circle cx="34.5" cy="33.5" r="7.5" fill="#101114" stroke="white" strokeWidth="2" />
            <path d="M32 36L37 31M35 30.5L37.5 33" stroke="#FCD34D" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}

        {id === 'match' && (
          <svg className="relative w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12" viewBox="0 0 48 48" fill="none">
            <defs>
              <linearGradient id="icon-match-grad" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={iconColors.primary} />
                <stop offset="100%" stopColor={iconColors.secondary} />
              </linearGradient>
            </defs>
            <circle cx="24" cy="24" r="16" fill="url(#icon-match-grad)" />
            <circle cx="24" cy="24" r="14.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
            <circle cx="24" cy="24" r="9.5" stroke="white" strokeWidth="2.4" strokeOpacity="0.9" />
            <circle cx="24" cy="24" r="4.2" fill="white" />
            {/* Precision check / dart */}
            <circle cx="35" cy="14" r="7" fill="#101114" stroke="white" strokeWidth="2" />
            <path d="M32.2 14L34.1 15.9L37.8 12.2" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}

        {id === 'grow' && (
          <svg className="relative w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12" viewBox="0 0 48 48" fill="none">
            <defs>
              <linearGradient id="icon-grow-grad" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={iconColors.primary} />
                <stop offset="100%" stopColor={iconColors.secondary} />
              </linearGradient>
            </defs>
            <rect x="8" y="8" width="32" height="32" rx="9" fill="url(#icon-grow-grad)" />
            <rect x="9.5" y="9.5" width="29" height="29" rx="7.5" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
            {/* Rising steps & upward arrow */}
            <rect x="14" y="27" width="4.5" height="7" rx="2" fill="white" fillOpacity="0.72" />
            <rect x="21.5" y="22" width="4.5" height="12" rx="2" fill="white" fillOpacity="0.86" />
            <rect x="29" y="16" width="4.5" height="18" rx="2" fill="white" />
            <path d="M14.5 22L22 15.5L26 18.5L33.5 11.5" stroke="#101114" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M29.5 11.5H33.5V15.5" stroke="#101114" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
    </motion.div>
  );
}
