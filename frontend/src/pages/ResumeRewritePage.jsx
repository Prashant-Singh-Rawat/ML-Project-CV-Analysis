import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';

const SECTIONS = ['Summary', 'Experience', 'Projects', 'Skills', 'Achievements'];

export default function ResumeRewriteAssistant() {
  const [section, setSection] = useState('Summary');
  const [content, setContent] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(null);

  const handleRewrite = async () => {
    if (!content.trim()) { setError('Please enter some content to rewrite.'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const res = await api.post('/features/rewrite', { section: section.toLowerCase(), content });
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || classifyError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF6EF] pt-10 pb-20 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <EditorialPageHeader
          badge="AI Writing Assistant"
          badgeBg="#E7EDFF"
          badgeColor="#3569F6"
          title="Resume Rewrite Assistant"
          subtitle="Transform generic resume content into ATS-optimized, high-impact professional language instantly."
        />

        <div className="flex flex-wrap gap-2 justify-center mb-8">
          {SECTIONS.map(s => (
            <button
              key={s}
              onClick={() => setSection(s)}
              className={`px-5 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                section === s
                  ? 'bg-[#101114] text-white shadow-sm'
                  : 'bg-white text-[#525560] hover:text-[#101114] border border-[#101114]/10'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.1 } }}
          className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-[0_14px_40px_rgba(16,17,20,0.04)] mb-6"
        >
          <label className="block text-sm font-semibold text-[#101114] mb-3">
            Your Current {section} Content
          </label>
          <textarea
            rows={6}
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder={`Paste your ${section.toLowerCase()} content here...`}
            className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-5 py-4 text-[#101114] placeholder-[#787B87] text-sm resize-none focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
          />
          {error && <p className="text-red-600 text-xs mt-2 font-semibold">{error}</p>}
          <div className="flex justify-end mt-5">
            <button
              onClick={handleRewrite}
              disabled={loading}
              className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-8 py-3.5 rounded-full shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Rewriting...</>
              ) : 'Rewrite with AI'}
            </button>
          </div>
        </motion.div>

        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
              <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm">
                <h3 className="font-display text-[#101114] font-bold text-lg mb-4 flex items-center gap-2">
                  <span className="w-7 h-7 bg-[#E3EDDF] rounded-lg flex items-center justify-center text-[#1E7348] text-sm">✓</span>
                  AI-Enhanced Suggestions
                </h3>
                <div className="space-y-3">
                  {result.suggestions.map((s, i) => (
                    <div
                      key={i}
                      className={`relative rounded-2xl p-4 border transition-all cursor-pointer ${
                        applied === i
                          ? 'border-[#1E7348]/50 bg-[#E3EDDF]/40'
                          : 'border-[#101114]/10 bg-[#FBF6EF]/50 hover:border-[#3569F6]/40 hover:bg-white'
                      }`}
                      onClick={() => setApplied(i)}
                    >
                      <p className="text-[#101114] text-sm leading-relaxed pr-16">{s}</p>
                      {applied === i && (
                        <span className="absolute top-3 right-3 text-xs bg-[#E3EDDF] text-[#1E7348] px-2.5 py-0.5 rounded-full font-bold">
                          Selected ✓
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#FAF3D3]/60 border border-[#D49A1A]/25 rounded-3xl p-6 sm:p-8">
                <h3 className="font-display text-[#101114] font-bold text-base mb-3">Pro Tips for {section}</h3>
                <ul className="space-y-2">
                  {result.tips.map((tip, i) => (
                    <li key={i} className="text-[#525560] text-sm flex items-start gap-2">
                      <span className="text-[#9A6E04] mt-0.5 font-bold">→</span> {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
