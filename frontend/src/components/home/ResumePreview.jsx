import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiCheck,
  FiAlertCircle,
  FiArrowRight,
  FiFileText,
  FiSliders,
  FiDownload,
  FiLayout,
  FiLayers,
} from 'react-icons/fi';

const SAMPLE_ANALYSIS = {
  atsScore: 86,
  qualityScore: 88,
  targetRole: 'Full-Stack Software Engineer',
  skillsDetected: ['React', 'TypeScript', 'Python', 'FastAPI', 'PostgreSQL', 'Tailwind CSS'],
  missingKeywords: ['Docker', 'CI/CD', 'Redis', 'Unit Testing'],
  strengths: [
    'Clear reverse-chronological structure with scannable section headers',
    'Strong technical skill clustering aligned with modern product roles',
    'Concise 1-page density with readable hierarchy',
  ],
  suggestions: [
    'Add measurable outcome metrics (e.g., latency reduction or user impact) to recent bullets',
    'Include Docker and automated testing keywords if applicable to your projects',
  ],
};

const BUILDER_TEMPLATES = [
  {
    id: 'Cascade',
    name: 'Cascade',
    tag: 'Two-Column Editorial',
    accent: '#3569F6',
    bg: '#E7EDFF',
    role: 'Software Engineer',
    candidate: 'Ananya Sharma',
  },
  {
    id: 'Cubic',
    name: 'Cubic',
    tag: 'Structured Header',
    accent: '#1E7348',
    bg: '#E3EDDF',
    role: 'Data Scientist',
    candidate: 'Rohan Mehta',
  },
  {
    id: 'Crisp',
    name: 'Crisp',
    tag: 'Minimal Single-Column',
    accent: '#6D28D9',
    bg: '#EDE5F5',
    role: 'Product Designer',
    candidate: 'Meera Nair',
  },
];

export default function ResumePreview({ onLaunchAnalyzer }) {
  const [activeTemplate, setActiveTemplate] = useState('Cascade');
  const currentTpl =
    BUILDER_TEMPLATES.find((t) => t.id === activeTemplate) || BUILDER_TEMPLATES[0];

  return (
    <div className="bg-[#FBF6EF]">
      {/* C. AI Resume Analysis Showcase */}
      <section aria-label="AI Resume Analysis Showcase" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-5 space-y-6">
              <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
                AI Resume Analysis Showcase
              </span>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-[-0.035em] text-[#101114] leading-[1.08]">
                Instant clarity on what recruiters and ATS see.
              </h2>
              <p className="text-[15px] sm:text-base text-[#525560] leading-relaxed">
                Upload your real resume to receive a live diagnostic breakdown from our FastAPI + scikit-learn + BERT backend—covering ATS compatibility, detected skills, missing keywords, and actionable edits.
              </p>

              <div className="space-y-3 pt-1">
                {[
                  '0–100 ATS compatibility & structural quality scoring',
                  'Automatic skill extraction vs. missing target keywords',
                  'Specific strengths & actionable bullet improvements',
                ].map((point) => (
                  <div key={point} className="flex items-start gap-2.5 text-sm text-[#101114] font-medium">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-[#E3EDDF] text-[#1E7348] flex items-center justify-center shrink-0">
                      <FiCheck size={12} aria-hidden="true" />
                    </span>
                    <span>{point}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onLaunchAnalyzer}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-sm font-semibold shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all cursor-pointer"
                >
                  <span>Analyze My Real Resume</span>
                  <FiArrowRight size={15} aria-hidden="true" />
                </button>
                <Link
                  to="/ats-score"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-white border border-[#101114]/14 text-sm font-semibold text-[#101114] hover:border-[#3569F6] transition-colors"
                >
                  <span>Try ATS Checker</span>
                </Link>
              </div>
            </div>

            {/* Right Dashboard Preview (Clearly Labeled Demo Preview) */}
            <div className="lg:col-span-7">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5 }}
                className="rounded-[2rem] bg-white border border-[#101114]/10 p-5 sm:p-8 shadow-[0_24px_60px_rgba(16,17,20,0.08)]"
              >
                {/* Header strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-[#101114]/8">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EDE5F5] text-[#6D28D9] text-[11px] font-bold uppercase tracking-wider">
                      Interactive Sample Preview
                    </span>
                    <h3 className="font-display text-lg font-bold text-[#101114] mt-2">
                      {SAMPLE_ANALYSIS.targetRole}
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#787B87]">
                      Demo Output
                    </span>
                    <p className="text-xs text-[#525560]">Upload yours below for live AI results</p>
                  </div>
                </div>

                {/* Dual Score Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  <div className="rounded-2xl bg-[#E7EDFF]/65 border border-[#3569F6]/15 p-4 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[#525560]">ATS Compatibility</span>
                      <div className="font-display text-3xl font-extrabold text-[#101114] mt-1">
                        {SAMPLE_ANALYSIS.atsScore}
                        <span className="text-sm font-semibold text-[#525560]"> / 100</span>
                      </div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center font-display font-bold text-sm text-[#3569F6] shadow-xs">
                      Strong
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#E3EDDF]/65 border border-[#1E7348]/15 p-4 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[#525560]">Resume Quality</span>
                      <div className="font-display text-3xl font-extrabold text-[#101114] mt-1">
                        {SAMPLE_ANALYSIS.qualityScore}
                        <span className="text-sm font-semibold text-[#525560]"> / 100</span>
                      </div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center font-display font-bold text-sm text-[#1E7348] shadow-xs">
                      A-
                    </div>
                  </div>
                </div>

                {/* Skills Detected & Missing Keywords */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
                  <div className="rounded-2xl bg-[#F5F3EF] p-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#525560] mb-3">
                      Skills Detected
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SAMPLE_ANALYSIS.skillsDetected.map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-1 rounded-full bg-white border border-[#1E7348]/20 text-xs font-medium text-[#166534]"
                        >
                          ✓ {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F5F3EF] p-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#525560] mb-3">
                      Missing Keywords
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SAMPLE_ANALYSIS.missingKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="px-2.5 py-1 rounded-full bg-white border border-[#C2561A]/25 text-xs font-medium text-[#9A3412]"
                        >
                          + {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Strengths & Suggestions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#1E7348]">
                      Strengths
                    </div>
                    <ul className="space-y-2">
                      {SAMPLE_ANALYSIS.strengths.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-[#525560] leading-relaxed">
                          <FiCheck className="text-[#1E7348] mt-0.5 shrink-0" size={13} aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#C2561A]">
                      Improvement Suggestions
                    </div>
                    <ul className="space-y-2">
                      {SAMPLE_ANALYSIS.suggestions.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-[#525560] leading-relaxed">
                          <FiAlertCircle className="text-[#C2561A] mt-0.5 shrink-0" size={13} aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* D. CV Builder Showcase */}
      <section
        aria-label="CV Builder Showcase"
        className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#F5F3EF] border-t border-[#101114]/8"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Interactive Template Preview */}
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="rounded-[2rem] bg-white border border-[#101114]/10 p-6 sm:p-8 shadow-[0_18px_46px_rgba(16,17,20,0.06)]">
              {/* Template switcher pills */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <span className="text-xs font-bold uppercase tracking-wider text-[#787B87]">
                  Live Template Preview
                </span>
                <div className="inline-flex gap-1.5 p-1 rounded-full bg-[#F5F3EF]">
                  {BUILDER_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setActiveTemplate(tpl.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        activeTemplate === tpl.id
                          ? 'bg-[#101114] text-white shadow-xs'
                          : 'text-[#525560] hover:text-[#101114]'
                      }`}
                    >
                      {tpl.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Stylized Document Mockup */}
              <div className="rounded-2xl border border-[#101114]/10 bg-[#FBF6EF] p-5 sm:p-6 min-h-[340px] flex flex-col justify-between">
                <div className="bg-white rounded-xl border border-[#101114]/8 overflow-hidden shadow-sm">
                  {activeTemplate === 'Cascade' && (
                    <div className="grid grid-cols-12 min-h-[270px]">
                      <div className="col-span-4 p-4 text-white space-y-4" style={{ backgroundColor: currentTpl.accent }}>
                        <div>
                          <div className="text-xs font-bold">{currentTpl.candidate}</div>
                          <div className="text-[10px] text-white/75">{currentTpl.role}</div>
                        </div>
                        <div className="space-y-1.5 pt-2 border-t border-white/20">
                          <div className="text-[9px] uppercase tracking-wider text-white/70">Skills</div>
                          <div className="h-1.5 w-4/5 bg-white/30 rounded" />
                          <div className="h-1.5 w-3/5 bg-white/30 rounded" />
                          <div className="h-1.5 w-5/6 bg-white/30 rounded" />
                        </div>
                      </div>
                      <div className="col-span-8 p-5 space-y-4">
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: currentTpl.accent }}>
                            Experience
                          </div>
                          <div className="h-2 w-full bg-[#F5F3EF] rounded" />
                          <div className="h-2 w-5/6 bg-[#F5F3EF] rounded" />
                          <div className="h-2 w-3/4 bg-[#F5F3EF] rounded" />
                        </div>
                        <div className="space-y-1.5 pt-2 border-t border-[#101114]/6">
                          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: currentTpl.accent }}>
                            Projects &amp; Education
                          </div>
                          <div className="h-2 w-11/12 bg-[#F5F3EF] rounded" />
                          <div className="h-2 w-2/3 bg-[#F5F3EF] rounded" />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTemplate === 'Cubic' && (
                    <div className="min-h-[270px] flex flex-col">
                      <div className="p-4 text-white" style={{ backgroundColor: currentTpl.accent }}>
                        <div className="text-sm font-bold">{currentTpl.candidate}</div>
                        <div className="text-[10px] text-white/80">{currentTpl.role}</div>
                      </div>
                      <div className="p-5 grid grid-cols-12 gap-4 flex-1">
                        <div className="col-span-8 space-y-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: currentTpl.accent }}>
                            Work History
                          </div>
                          <div className="h-2 w-full bg-[#F5F3EF] rounded" />
                          <div className="h-2 w-5/6 bg-[#F5F3EF] rounded" />
                          <div className="h-2 w-4/5 bg-[#F5F3EF] rounded" />
                        </div>
                        <div className="col-span-4 space-y-2 border-l border-[#101114]/8 pl-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: currentTpl.accent }}>
                            Core Stack
                          </div>
                          <div className="h-2 w-full bg-[#E3EDDF] rounded" />
                          <div className="h-2 w-4/5 bg-[#E3EDDF] rounded" />
                          <div className="h-2 w-5/6 bg-[#E3EDDF] rounded" />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTemplate === 'Crisp' && (
                    <div className="min-h-[270px] p-5 space-y-4">
                      <div className="border-b border-[#101114]/10 pb-3">
                        <div className="text-base font-extrabold text-[#101114]">{currentTpl.candidate}</div>
                        <div className="text-[11px] font-semibold" style={{ color: currentTpl.accent }}>
                          {currentTpl.role}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: currentTpl.accent }}>
                          Summary
                        </div>
                        <div className="h-2 w-full bg-[#F5F3EF] rounded" />
                        <div className="h-2 w-10/12 bg-[#F5F3EF] rounded" />
                      </div>
                      <div className="space-y-2 pt-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: currentTpl.accent }}>
                          Experience &amp; Impact
                        </div>
                        <div className="h-2 w-full bg-[#F5F3EF] rounded" />
                        <div className="h-2 w-4/5 bg-[#F5F3EF] rounded" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-[#525560]">
                  <span>
                    Selected: <strong className="text-[#101114]">{currentTpl.name}</strong> ({currentTpl.tag})
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#101114]/8 font-medium">
                    A4 PDF Ready
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Builder Details */}
          <div className="lg:col-span-6 order-1 lg:order-2 space-y-6">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
              CV Builder Showcase
            </span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-[-0.035em] text-[#101114] leading-[1.08]">
              Craft clean, ATS-safe resumes with live visual editing.
            </h2>
            <p className="text-[15px] sm:text-base text-[#525560] leading-relaxed">
              Build from scratch or refine an existing profile with structured sections, customizable color accents, instant side-by-side preview, and high-resolution PDF export.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {[
                { icon: FiLayout, label: 'Professional templates' },
                { icon: FiFileText, label: 'Real-time live preview' },
                { icon: FiSliders, label: 'Resume customization' },
                { icon: FiLayers, label: 'Clean section management' },
                { icon: FiDownload, label: 'One-click PDF export' },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.label}
                    className="flex items-center gap-3 rounded-2xl bg-white border border-[#101114]/8 px-4 py-3"
                  >
                    <span className="w-8 h-8 rounded-xl bg-[#E7EDFF] text-[#3569F6] flex items-center justify-center shrink-0">
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-[#101114]">{feat.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                to="/resume-builder"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-sm font-semibold shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all"
              >
                <span>Build Your Resume</span>
                <FiArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                to="/cv"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-white border border-[#101114]/14 text-sm font-semibold text-[#101114] hover:border-[#3569F6] transition-colors"
              >
                <span>Explore Academic CV</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
