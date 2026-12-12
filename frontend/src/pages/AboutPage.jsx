import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiCpu,
  FiArrowRight,
  FiZap,
  FiShield,
  FiTarget,
  FiHeart,
} from 'react-icons/fi';

const CAPABILITIES = [
  { num: 'NLP', label: 'spaCy Entity Extraction' },
  { num: 'BERT', label: 'Semantic Skill Matching' },
  { num: '0–100', label: 'ATS Compatibility Scoring' },
  { num: '12+', label: 'Career Intelligence Tools' },
];

const VALUES = [
  { icon: <FiTarget size={22} />, title: 'Results-Driven', desc: 'Every feature is designed to give candidates clear, actionable feedback they can apply immediately.' },
  { icon: <FiShield size={22} />, title: 'Privacy First', desc: 'Your resume data is processed securely and used strictly for your analysis and history.' },
  { icon: <FiZap size={22} />, title: 'Accessible to All', desc: 'Modern AI career tools should be approachable, fast, and easy for every applicant to use.' },
  { icon: <FiHeart size={22} />, title: 'Human-Centered AI', desc: 'AI assists—it never replaces your authentic experience, voice, and accomplishments.' },
];

export default function AboutPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#FBF6EF] text-[#101114]">
      {/* Editorial Hero */}
      <div
        className="py-20 sm:py-24 px-6 text-center border-b border-[#101114]/8"
        style={{
          background: 'linear-gradient(180deg, #EDE5F5 0%, #E7EDFF 55%, #FBF6EF 100%)',
        }}
      >
        <div className="max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/80 border border-[#101114]/10 text-xs font-semibold text-[#3569F6] mb-6">
            <FiCpu size={14} aria-hidden="true" />
            <span>About TonyCV</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-[-0.035em] leading-[1.06] text-[#101114] mb-6">
            Built to make career intelligence clear and accessible.
          </h1>
          <p className="text-[#525560] text-lg max-w-2xl mx-auto leading-relaxed">
            Qualified candidates are often filtered out by automated tracking systems simply because their resumes lack structural alignment or key terminology. TonyCV brings transparent NLP and ML insights directly to job seekers.
          </p>
        </div>
      </div>

      {/* Capabilities Strip */}
      <div className="py-12 px-6 bg-[#F5F3EF] border-b border-[#101114]/8">
        <div className="max-w-5xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-6">
          {CAPABILITIES.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className="bg-white rounded-2xl border border-[#101114]/8 p-5 text-center shadow-xs"
            >
              <div className="font-display text-3xl font-extrabold text-[#3569F6] mb-1">{s.num}</div>
              <div className="text-[#525560] text-xs sm:text-sm font-semibold">{s.label}</div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Platform Architecture Story */}
      <div className="py-20 px-6 max-w-5xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-4">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
              The Platform
            </span>
            <h2 className="font-display text-3xl font-extrabold text-[#101114]">
              Practical AI built on open, modern engineering.
            </h2>
            <p className="text-[#525560] leading-relaxed">
              TonyCV pairs a React frontend with a FastAPI machine-learning backend powered by scikit-learn classification, spaCy entity extraction, and sentence-transformer semantic matching.
            </p>
            <p className="text-[#525560] leading-relaxed">
              Instead of opaque black-box scores, TonyCV breaks down ATS formatting, detected skills, missing role keywords, and next-step career roadmaps in plain language.
            </p>
          </div>

          <div className="rounded-3xl bg-white border border-[#101114]/10 p-7 space-y-4 shadow-sm">
            <h3 className="font-display text-lg font-bold text-[#101114]">Core Technology Stack</h3>
            {[
              { layer: 'Frontend UI', detail: 'React 19, Vite, Tailwind CSS, Framer Motion' },
              { layer: 'Backend API', detail: 'FastAPI, Pydantic, SlowAPI Rate Limiting' },
              { layer: 'NLP & ML Engine', detail: 'scikit-learn, spaCy, BERT Semantic Embeddings' },
              { layer: 'Export & Auth', detail: 'PDF Resume Builder, JWT & OAuth Authentication' },
            ].map((item) => (
              <div key={item.layer} className="flex items-start justify-between gap-4 py-2.5 border-b border-[#101114]/6 last:border-0">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3569F6]">{item.layer}</span>
                <span className="text-sm text-[#525560] text-right">{item.detail}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Values */}
      <div className="py-20 px-6 bg-[#F5F3EF] border-y border-[#101114]/8">
        <div className="max-w-5xl mx-auto">
          <h2 className="font-display text-3xl font-extrabold text-[#101114] text-center mb-12">Design Principles</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {VALUES.map((v, i) => (
              <motion.div
                key={v.title}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className="p-6 rounded-3xl border border-[#101114]/8 bg-white shadow-xs"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#E7EDFF] text-[#3569F6] flex items-center justify-center mb-4">
                  {v.icon}
                </div>
                <h3 className="font-display font-bold text-[#101114] mb-2">{v.title}</h3>
                <p className="text-[#525560] text-sm leading-relaxed">{v.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Final CTA */}
      <div className="py-20 px-6 text-center">
        <div
          className="max-w-4xl mx-auto rounded-[2rem] border border-[#101114]/10 p-10 sm:p-14"
          style={{ background: 'linear-gradient(135deg, #EDE5F5 0%, #E7EDFF 50%, #F8DCC7 100%)' }}
        >
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[#101114] mb-4">
            Ready to evaluate your resume?
          </h2>
          <p className="text-[#525560] mb-8 max-w-lg mx-auto">
            Upload your resume for instant AI scoring or build a clean, ATS-compatible CV from scratch.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={() => navigate('/analyze')}
              className="px-8 py-4 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold rounded-full shadow-lg transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <span>Analyze My Resume</span>
              <FiArrowRight size={16} />
            </button>
            <button
              onClick={() => navigate('/resume-builder')}
              className="px-8 py-4 bg-white/85 hover:bg-white border border-[#101114]/14 text-[#101114] font-semibold rounded-full transition-all cursor-pointer"
            >
              Build My Resume
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
