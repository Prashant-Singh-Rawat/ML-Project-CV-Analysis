import React from 'react';
import { FiArrowRight, FiFileText } from 'react-icons/fi';
import { useHeroClock } from '../../hooks/useHeroClock';
import GradientBackground from './GradientBackground';
import AnimatedHeadline from './AnimatedHeadline';

/**
 * Full-bleed Vela-inspired Hero Section (~78-82% viewport height)
 * with synchronized rotating headline, dynamic gradient layers,
 * glossy 3D-style icons, and direct CTAs into TonyCV workflows.
 */
export default function AnimatedHero({ onAnalyzeClick, onExploreBuilder }) {
  const {
    activeIndex,
    activeState,
    states,
    isPaused,
    reducedMotion,
    selectIndex,
  } = useHeroClock();

  return (
    <section
      aria-label="TonyCV Hero"
      className="relative min-h-[78vh] flex flex-col justify-center overflow-hidden pt-12 pb-24 sm:pt-16 sm:pb-28 px-4 sm:px-6 lg:px-8"
    >
      <GradientBackground activeIndex={activeIndex} isPaused={isPaused} />

      <div className="relative z-10 max-w-6xl mx-auto w-full flex flex-col items-center text-center">
        {/* Animated Oversized Headline + Glossy Icon */}
        <AnimatedHeadline
          activeState={activeState}
          reducedMotion={reducedMotion}
          isPaused={isPaused}
        />

        {/* Primary & Secondary CTAs */}
        <div className="mt-9 sm:mt-11 flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4 w-full sm:w-auto">
          <button
            type="button"
            onClick={onAnalyzeClick}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white font-semibold text-[15px] shadow-[0_14px_32px_rgba(16,17,20,0.20)] hover:shadow-[0_16px_36px_rgba(53,105,246,0.32)] transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          >
            <span>Analyze My Resume</span>
            <FiArrowRight size={17} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onExploreBuilder}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full bg-white/85 hover:bg-white text-[#101114] font-semibold text-[15px] border border-[#101114]/14 shadow-[0_8px_22px_rgba(16,17,20,0.06)] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          >
            <FiFileText size={16} className="text-[#3569F6]" aria-hidden="true" />
            <span>Explore CV Builder</span>
          </button>
        </div>

        {/* Description & Supporting Trust Statement */}
        <p className="mt-7 max-w-2xl text-[15px] sm:text-[17px] text-[#525560] leading-relaxed font-normal">
          Turn your resume into a career advantage with intelligent AI-powered analysis, ATS insights, skill matching, and personalized career recommendations.
        </p>

        <p className="mt-3 text-xs sm:text-[13px] font-medium text-[#787B87] tracking-tight">
          Your next career opportunity starts with a stronger resume.
        </p>

        {/* Interactive State Indicators */}
        <div
          className="mt-8 inline-flex items-center gap-1.5 p-1.5 rounded-full bg-white/65 backdrop-blur-md border border-[#101114]/8 shadow-xs"
          role="tablist"
          aria-label="TonyCV capability highlights"
        >
          {states.map((st, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectIndex(idx)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 cursor-pointer ${
                  active
                    ? 'bg-[#101114] text-white shadow-sm'
                    : 'text-[#525560] hover:text-[#101114]'
                }`}
              >
                {st.word}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
