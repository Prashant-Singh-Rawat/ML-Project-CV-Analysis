import React from 'react';
import { motion } from 'framer-motion';

const CAPABILITY_HIGHLIGHTS = [
  {
    code: '01',
    title: 'AI Resume Analysis',
    detail: 'NLP entity extraction & BERT semantic skill matching across your CV.',
    badge: 'NLP + ML Engine',
    bg: '#E7EDFF',
    accent: '#3569F6',
  },
  {
    code: '02',
    title: 'ATS Compatibility',
    detail: '0–100 scoring across formatting, keyword coverage, and section completeness.',
    badge: '0–100 Score',
    bg: '#EDE5F5',
    accent: '#6D28D9',
  },
  {
    code: '03',
    title: 'Intelligent Job Matching',
    detail: 'Role-fit evaluation against job descriptions with tailored gap guidance.',
    badge: 'Semantic Match',
    bg: '#E3EDDF',
    accent: '#15803D',
  },
];

/**
 * Cream-colored capability statistics & highlight section
 * connected to the hero via a smooth curved SVG notch.
 */
export default function CurvedStatsSection() {
  return (
    <section
      aria-label="Core Capabilities"
      className="relative z-20 bg-[#FBF6EF] -mt-12 sm:-mt-16 pt-6 pb-20 sm:pb-24 px-4 sm:px-6 lg:px-8"
    >
      {/* Smooth Curved Notch SVG bridging hero gradient into Cream #FBF6EF */}
      <div
        className="absolute inset-x-0 -top-11 sm:-top-15 h-12 sm:h-16 overflow-hidden pointer-events-none"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="w-full h-full block"
        >
          <path
            d="M0,96 L0,48 C360,96 520,0 720,0 C920,0 1080,96 1440,48 L1440,96 Z"
            fill="#FBF6EF"
          />
        </svg>
      </div>

      <div className="max-w-7xl mx-auto">
        <div className="rounded-[2rem] bg-[#F5F3EF] border border-[#101114]/8 p-7 sm:p-10 lg:p-14 shadow-[0_14px_42px_rgba(16,17,20,0.04)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left: Headline + 3 Verified Capability Highlights */}
            <div className="lg:col-span-8 space-y-8">
              <div className="space-y-3">
                <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
                  Built for Modern Hiring
                </span>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-[-0.035em] text-[#101114] leading-[1.08]">
                  Better resumes. Smarter opportunities.
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {CAPABILITY_HIGHLIGHTS.map((item, idx) => (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.45, delay: idx * 0.08 }}
                    className="rounded-2xl bg-white border border-[#101114]/8 p-5 flex flex-col justify-between gap-4 shadow-[0_4px_16px_rgba(16,17,20,0.03)] hover:shadow-[0_12px_28px_rgba(16,17,20,0.06)] transition-shadow"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-display text-2xl font-extrabold tracking-tight"
                        style={{ color: item.accent }}
                      >
                        {item.code}
                      </span>
                      <span
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold"
                        style={{ backgroundColor: item.bg, color: item.accent }}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#101114] tracking-tight mb-1.5">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-[#525560] leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Right: Minimal Editorial Line-Art Illustration */}
            <div className="lg:col-span-4 flex justify-center lg:justify-end">
              <div className="w-full max-w-[300px] rounded-3xl bg-white/80 border border-[#101114]/8 p-6 shadow-xs">
                <svg
                  viewBox="0 0 260 220"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-auto"
                  aria-hidden="true"
                >
                  {/* Subtle grid background */}
                  <rect x="14" y="14" width="232" height="192" rx="18" fill="#FBF6EF" stroke="#101114" strokeOpacity="0.08" />
                  {/* Resume sheet wireframe */}
                  <rect x="38" y="34" width="122" height="152" rx="12" fill="#FFFFFF" stroke="#101114" strokeWidth="1.5" />
                  <circle cx="62" cy="58" r="10" fill="#E7EDFF" stroke="#3569F6" strokeWidth="1.5" />
                  <path d="M82 54H138M82 63H124" stroke="#101114" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M54 88H142M54 102H132M54 116H118" stroke="#101114" strokeOpacity="0.3" strokeWidth="1.6" strokeLinecap="round" />
                  {/* Highlighted skill bars */}
                  <rect x="54" y="136" width="40" height="14" rx="7" fill="#EDE5F5" stroke="#6D28D9" strokeOpacity="0.4" />
                  <rect x="100" y="136" width="44" height="14" rx="7" fill="#E3EDDF" stroke="#15803D" strokeOpacity="0.4" />
                  <rect x="54" y="158" width="58" height="10" rx="5" fill="#F8DCC7" />
                  {/* Floating match arc & spark */}
                  <circle cx="192" cy="86" r="34" fill="#FFFFFF" stroke="#101114" strokeWidth="1.5" />
                  <circle
                    cx="192"
                    cy="86"
                    r="23"
                    stroke="#3569F6"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="112 36"
                  />
                  <path
                    d="M192 75L194.5 83.5L203 86L194.5 88.5L192 97L189.5 88.5L181 86L189.5 83.5L192 75Z"
                    fill="#3569F6"
                  />
                  {/* Connector line */}
                  <path
                    d="M160 120C178 120 192 128 192 146"
                    stroke="#3569F6"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <rect x="150" y="148" width="84" height="32" rx="10" fill="#101114" />
                  <path d="M164 164H220" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.85" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
