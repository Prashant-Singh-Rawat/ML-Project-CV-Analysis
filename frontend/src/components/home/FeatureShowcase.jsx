import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiCpu,
  FiAward,
  FiFileText,
  FiTarget,
  FiTrendingUp,
  FiCompass,
  FiMail,
  FiEdit3,
  FiArrowRight,
  FiUploadCloud,
  FiCheckCircle,
} from 'react-icons/fi';

const PLATFORM_FEATURES = [
  {
    title: 'AI Resume Analyzer',
    desc: 'Deep NLP parsing, skill extraction, and role-fit evaluation powered by ML and BERT.',
    to: '/analyze',
    icon: FiCpu,
    tint: '#E7EDFF',
    accent: '#3569F6',
  },
  {
    title: 'ATS Score Checker',
    desc: 'Instant 0–100 ATS compatibility scoring with formatting and keyword diagnostics.',
    to: '/ats-score',
    icon: FiAward,
    tint: '#EDE5F5',
    accent: '#6D28D9',
  },
  {
    title: 'Resume Builder',
    desc: 'Structured templates, live preview, section controls, and instant PDF export.',
    to: '/resume-builder',
    icon: FiFileText,
    tint: '#F8DCC7',
    accent: '#C2561A',
  },
  {
    title: 'Job Description Matching',
    desc: 'Compare your CV against any target job posting using semantic similarity.',
    to: '/jd-match',
    icon: FiTarget,
    tint: '#FAF3D3',
    accent: '#9A6E04',
  },
  {
    title: 'Skill Gap Analysis',
    desc: 'Spot missing technical competencies and explore curated learning resources.',
    to: '/skill-gap',
    icon: FiTrendingUp,
    tint: '#E3EDDF',
    accent: '#1E7348',
  },
  {
    title: 'Career Roadmap',
    desc: 'Generate a personalized step-by-step growth timeline tailored to your goals.',
    to: '/career-roadmap',
    icon: FiCompass,
    tint: '#E7EDFF',
    accent: '#3569F6',
  },
  {
    title: 'AI Cover Letter Generator',
    desc: 'Craft tailored, recruiter-ready cover letters aligned with your resume profile.',
    to: '/cover-letter',
    icon: FiMail,
    tint: '#EDE5F5',
    accent: '#6D28D9',
  },
  {
    title: 'Resume Improvement Suggestions',
    desc: 'Transform passive bullet points into ATS-friendly, impact-driven statements.',
    to: '/ai-rewrite',
    icon: FiEdit3,
    tint: '#F8DCC7',
    accent: '#C2561A',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Upload your resume.',
    desc: 'Drop in an existing PDF or start inside our structured CV Builder with live preview.',
    icon: FiUploadCloud,
    tint: '#E7EDFF',
    accent: '#3569F6',
  },
  {
    num: '02',
    title: 'Let AI analyze your profile.',
    desc: 'Our NLP & BERT engine scores ATS readiness, extracts skills, and maps role alignment.',
    icon: FiCpu,
    tint: '#EDE5F5',
    accent: '#6D28D9',
  },
  {
    num: '03',
    title: 'Improve your resume and discover opportunities.',
    desc: 'Apply targeted keyword rewrites, close skill gaps, and explore tailored career paths.',
    icon: FiCheckCircle,
    tint: '#E3EDDF',
    accent: '#1E7348',
  },
];

export default function FeatureShowcase() {
  return (
    <div className="bg-[#FBF6EF]">
      {/* A. Platform Overview */}
      <section aria-label="Platform Overview" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-3xl mb-12 sm:mb-16 space-y-4">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
              Platform Overview
            </span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[3.1rem] font-extrabold tracking-[-0.035em] text-[#101114] leading-[1.06]">
              Everything you need to move your career forward.
            </h2>
            <p className="text-[15px] sm:text-base text-[#525560] leading-relaxed max-w-2xl">
              From instant ATS scoring to semantic job-description matching and interactive CV building, every tool works together in one cohesive workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLATFORM_FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={feat.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: (idx % 4) * 0.06 }}
                >
                  <Link
                    to={feat.to}
                    className="group h-full flex flex-col justify-between rounded-3xl bg-white border border-[#101114]/8 p-6 shadow-[0_6px_22px_rgba(16,17,20,0.03)] hover:shadow-[0_18px_38px_rgba(16,17,20,0.08)] hover:-translate-y-1 hover:border-[#3569F6]/30 transition-all duration-300"
                  >
                    <div>
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center mb-5 transition-transform duration-300 group-hover:scale-105"
                        style={{ backgroundColor: feat.tint, color: feat.accent }}
                      >
                        <Icon size={21} aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#101114] tracking-tight mb-2">
                        {feat.title}
                      </h3>
                      <p className="text-[13.5px] text-[#525560] leading-relaxed">
                        {feat.desc}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[#101114]/[0.06] flex items-center justify-between text-xs font-semibold text-[#101114] group-hover:text-[#3569F6] transition-colors">
                      <span>Open tool</span>
                      <FiArrowRight
                        size={14}
                        className="transition-transform duration-300 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* B. How It Works (Horizontal Timeline on Desktop, Vertical on Mobile) */}
      <section
        aria-label="How It Works"
        className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#F5F3EF] border-y border-[#101114]/8"
      >
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
            <div className="space-y-3 max-w-2xl">
              <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
                How It Works
              </span>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-extrabold tracking-[-0.035em] text-[#101114] leading-[1.08]">
                Three deliberate steps from draft to interview-ready.
              </h2>
            </div>
            <Link
              to="/analyze"
              className="inline-flex items-center gap-2 self-start md:self-auto px-5 py-2.5 rounded-full bg-white border border-[#101114]/12 text-xs font-semibold text-[#101114] hover:border-[#3569F6] hover:text-[#3569F6] transition-colors"
            >
              <span>Start free analysis</span>
              <FiArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className="relative grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            {/* Desktop connecting timeline line */}
            <div
              className="hidden lg:block absolute top-11 left-[16%] right-[16%] h-px bg-[#101114]/12"
              aria-hidden="true"
            />

            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.num}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.08 }}
                  className="relative rounded-3xl bg-white border border-[#101114]/8 p-7 shadow-[0_6px_24px_rgba(16,17,20,0.03)]"
                >
                  <div className="flex items-center justify-between mb-6">
                    <div
                      className="relative z-10 w-12 h-12 rounded-2xl flex items-center justify-center border border-white shadow-xs"
                      style={{ backgroundColor: step.tint, color: step.accent }}
                    >
                      <Icon size={21} aria-hidden="true" />
                    </div>
                    <span className="font-display text-3xl font-extrabold tracking-tight text-[#101114]/15">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#101114] tracking-tight mb-2">
                    {step.num} — {step.title}
                  </h3>
                  <p className="text-sm text-[#525560] leading-relaxed">{step.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
