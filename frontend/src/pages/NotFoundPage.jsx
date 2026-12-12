import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiArrowLeft, FiCompass, FiFileText, FiSearch } from 'react-icons/fi';

/**
 * NEXOVA-inspired cinematic cosmic 404 page adapted to TonyCV.
 */
export default function NotFoundPage() {
  return (
    <section
      aria-label="Page Not Found"
      className="relative min-h-[82vh] flex items-center justify-center overflow-hidden bg-[#090B12] text-white px-4 py-20"
    >
      {/* Subtle orbital cosmic glow layers */}
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(60% 55% at 50% 42%, rgba(53,105,246,0.22) 0%, rgba(109,40,217,0.12) 45%, rgba(9,11,18,0) 80%)',
        }}
      />

      {/* Orbital Planet SVG */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-45"
        aria-hidden="true"
      >
        <svg width="560" height="560" viewBox="0 0 560 560" fill="none">
          <circle cx="280" cy="280" r="220" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="6 8" />
          <circle cx="280" cy="280" r="160" stroke="rgba(147,197,253,0.14)" strokeWidth="1" />
          <ellipse
            cx="280"
            cy="280"
            rx="255"
            ry="76"
            transform="rotate(-18 280 280)"
            stroke="rgba(196,181,253,0.22)"
            strokeWidth="1.2"
          />
        </svg>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative z-10 max-w-2xl mx-auto text-center space-y-6"
      >
        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/8 border border-white/15 text-xs font-semibold tracking-[0.14em] uppercase text-[#93C5FD]">
          Navigation Orbit Lost
        </span>

        <div className="font-display text-[6.5rem] sm:text-[9rem] font-extrabold leading-none tracking-[-0.06em] bg-gradient-to-b from-white via-white/90 to-white/30 bg-clip-text text-transparent select-none">
          404
        </div>

        <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
          This route drifted out of career orbit.
        </h1>

        <p className="text-sm sm:text-base text-white/65 max-w-lg mx-auto leading-relaxed">
          The page you are looking for does not exist or has moved. Return to the TonyCV workspace or jump straight into your resume tools.
        </p>

        <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-white text-[#101114] hover:bg-[#E7EDFF] font-semibold text-sm transition-colors"
          >
            <FiArrowLeft size={16} aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
          <Link
            to="/analyze"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#3569F6] hover:bg-[#2452D6] text-white font-semibold text-sm transition-colors"
          >
            <FiFileText size={16} aria-hidden="true" />
            <span>Analyze Resume</span>
          </Link>
          <Link
            to="/career-roadmap"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 text-white font-semibold text-sm transition-colors"
          >
            <FiCompass size={16} aria-hidden="true" />
            <span>Career Roadmap</span>
          </Link>
        </div>

        <div className="pt-4 flex items-center justify-center gap-2 text-xs text-white/45">
          <FiSearch size={13} aria-hidden="true" />
          <span>Tip: Press Ctrl+K (or use Search in the navbar) to jump to any tool.</span>
        </div>
      </motion.div>
    </section>
  );
}
