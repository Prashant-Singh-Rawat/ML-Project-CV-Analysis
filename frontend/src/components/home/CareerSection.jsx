import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiTrendingUp,
  FiTarget,
  FiCompass,
  FiSliders,
  FiArrowRight,
  FiMic,
  FiDollarSign,
  FiGlobe,
} from 'react-icons/fi';

const INTELLIGENCE_PILLARS = [
  {
    title: 'Skill gaps',
    desc: 'Identify technical and domain gaps relative to your target roles with curated learning paths.',
    to: '/skill-gap',
    icon: FiTrendingUp,
    bg: '#E7EDFF',
    accent: '#3569F6',
  },
  {
    title: 'Job compatibility',
    desc: 'Measure semantic alignment between your resume and specific job descriptions.',
    to: '/jd-match',
    icon: FiTarget,
    bg: '#EDE5F5',
    accent: '#6D28D9',
  },
  {
    title: 'Career opportunities',
    desc: 'Explore next-step roles, personalized career roadmaps, and salary expectations.',
    to: '/career-roadmap',
    icon: FiCompass,
    bg: '#E3EDDF',
    accent: '#1E7348',
  },
  {
    title: 'Recommended improvements',
    desc: 'Turn generic resume descriptions into concrete, high-impact achievements.',
    to: '/ai-rewrite',
    icon: FiSliders,
    bg: '#F8DCC7',
    accent: '#C2561A',
  },
];

export default function CareerSection({ onStartNow }) {
  return (
    <div className="bg-[#FBF6EF]">
      {/* E. Career Intelligence */}
      <section aria-label="Career Intelligence" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl space-y-3">
              <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
                Career Intelligence
              </span>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.9rem] font-extrabold tracking-[-0.035em] text-[#101114] leading-[1.08]">
                Understand where you stand and where to grow next.
              </h2>
            </div>

            {/* Quick links to additional career suite tools */}
            <div className="flex flex-wrap gap-2">
              <Link
                to="/interview-simulator"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#101114]/10 text-xs font-semibold text-[#101114] hover:border-[#3569F6] transition-colors"
              >
                <FiMic size={13} className="text-[#3569F6]" aria-hidden="true" />
                Interview Simulator
              </Link>
              <Link
                to="/salary-predict"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#101114]/10 text-xs font-semibold text-[#101114] hover:border-[#3569F6] transition-colors"
              >
                <FiDollarSign size={13} className="text-[#3569F6]" aria-hidden="true" />
                Salary Predictor
              </Link>
              <Link
                to="/portfolio-analyzer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#101114]/10 text-xs font-semibold text-[#101114] hover:border-[#3569F6] transition-colors"
              >
                <FiGlobe size={13} className="text-[#3569F6]" aria-hidden="true" />
                Portfolio Analyzer
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {INTELLIGENCE_PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <motion.div
                  key={pillar.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.07 }}
                >
                  <Link
                    to={pillar.to}
                    className="group flex flex-col sm:flex-row items-start gap-5 rounded-3xl bg-white border border-[#101114]/8 p-6 sm:p-7 shadow-[0_6px_24px_rgba(16,17,20,0.03)] hover:shadow-[0_18px_40px_rgba(16,17,20,0.07)] hover:-translate-y-0.5 hover:border-[#3569F6]/30 transition-all duration-300 h-full"
                  >
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105"
                      style={{ backgroundColor: pillar.bg, color: pillar.accent }}
                    >
                      <Icon size={24} aria-hidden="true" />
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-bold text-[#101114] tracking-tight capitalize">
                          {pillar.title}
                        </h3>
                        <FiArrowRight
                          size={16}
                          className="text-[#787B87] group-hover:text-[#3569F6] group-hover:translate-x-1 transition-all"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-sm text-[#525560] leading-relaxed">{pillar.desc}</p>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* F. Final Editorial CTA */}
      <section aria-label="Get Started Call to Action" className="pb-20 sm:pb-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div
            className="relative overflow-hidden rounded-[2.25rem] border border-[#101114]/10 px-6 py-16 sm:px-12 sm:py-20 text-center shadow-[0_24px_60px_rgba(16,17,20,0.06)]"
            style={{
              background:
                'linear-gradient(135deg, #EDE5F5 0%, #E7EDFF 48%, #F8DCC7 100%)',
            }}
          >
            <div className="relative z-10 max-w-3xl mx-auto space-y-7">
              <span className="inline-block px-4 py-1.5 rounded-full bg-white/80 border border-[#101114]/10 text-xs font-semibold text-[#101114]">
                TonyCV Career Platform
              </span>
              <h2 className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-[-0.04em] text-[#101114] leading-[1.04]">
                Your next opportunity deserves a better resume.
              </h2>
              <p className="text-[15px] sm:text-base text-[#525560] max-w-xl mx-auto leading-relaxed">
                Analyze your current CV, match it against your target role, or build an ATS-ready resume in minutes.
              </p>
              <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={onStartNow}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-[15px] font-semibold shadow-[0_14px_32px_rgba(16,17,20,0.18)] transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  <span>Start with TonyCV</span>
                  <FiArrowRight size={16} aria-hidden="true" />
                </button>
                <Link
                  to="/resume-builder"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full bg-white/85 hover:bg-white text-[#101114] text-[15px] font-semibold border border-[#101114]/12 transition-colors"
                >
                  <span>Open CV Builder</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
