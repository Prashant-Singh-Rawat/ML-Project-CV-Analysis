import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';

function ScoreGauge({ score }) {
  const pct = score / 100;
  const radius = 70;
  const circ = 2 * Math.PI * radius;
  const strokeDashoffset = circ * (1 - pct);
  const color = score >= 80 ? '#1E7348' : score >= 60 ? '#D49A1A' : '#DC2626';

  return (
    <div className="flex flex-col items-center">
      <svg width={180} height={180} viewBox="0 0 180 180">
        <circle cx={90} cy={90} r={radius} fill="none" stroke="rgba(16,17,20,0.08)" strokeWidth={12} />
        <circle
          cx={90} cy={90} r={radius}
          fill="none"
          stroke={color}
          strokeWidth={12}
          strokeDasharray={circ}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform="rotate(-90 90 90)"
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.4,0,.2,1)' }}
        />
        <text x={90} y={85} textAnchor="middle" fill="#101114" fontSize={32} fontWeight="800">{score}</text>
        <text x={90} y={108} textAnchor="middle" fill={color} fontSize={11} fontWeight="700">/100 ATS Score</text>
      </svg>
      <span className={`text-sm font-bold mt-1 ${score >= 80 ? 'text-[#1E7348]' : score >= 60 ? 'text-[#9A6E04]' : 'text-red-600'}`}>
        {score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : 'Needs Work'}
      </span>
    </div>
  );
}

export default function AtsScorePage() {
  const [cvText, setCvText] = useState('');
  const [skills, setSkills] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAnalyze = async () => {
    if (!cvText.trim()) { setError('Please paste your CV text.'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const res = await api.post('/features/ats-score', {
        cv_text: cvText,
        skills: skills.split(',').map(s => s.trim()).filter(Boolean),
      });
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
          badge="ATS Analyzer"
          badgeBg="#EDE5F5"
          badgeColor="#6D28D9"
          title="ATS Resume Score"
          subtitle="Get a comprehensive ATS compatibility score and discover exactly what to improve."
        />

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.08 } }}
          className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-[0_14px_40px_rgba(16,17,20,0.04)] mb-6"
        >
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-semibold text-[#101114] mb-2">Paste Your Resume Text *</label>
              <textarea
                rows={8}
                value={cvText}
                onChange={e => setCvText(e.target.value)}
                placeholder="Paste your full resume/CV text here..."
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-5 py-4 text-[#101114] placeholder-[#787B87] text-sm resize-none focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#101114] mb-2">Your Skills (comma-separated)</label>
              <input
                type="text"
                value={skills}
                onChange={e => setSkills(e.target.value)}
                placeholder="e.g. Python, React, SQL, Docker, Machine Learning"
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-5 py-3.5 text-[#101114] placeholder-[#787B87] text-sm focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
              />
            </div>
          </div>
          {error && <p className="text-red-600 text-xs mt-3 font-semibold">{error}</p>}
          <div className="flex justify-end mt-6">
            <button
              onClick={handleAnalyze}
              disabled={loading}
              className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-8 py-3.5 rounded-full shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Analyzing...</>
              ) : 'Analyze ATS Score'}
            </button>
          </div>
        </motion.div>

        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
              <div className="bg-white border border-[#101114]/10 rounded-3xl p-8 flex flex-col md:flex-row items-center gap-10 shadow-sm">
                <ScoreGauge score={result.score} />
                <div className="flex-1 w-full space-y-3">
                  <h3 className="font-display text-[#101114] font-bold text-xl mb-5">Category Breakdown</h3>
                  {Object.entries(result.categories).map(([cat, val]) => (
                    <div key={cat}>
                      <div className="flex justify-between text-xs font-semibold text-[#525560] mb-1">
                        <span>{cat}</span><span className="text-[#101114]">{val}%</span>
                      </div>
                      <div className="h-2 bg-[#F5F3EF] rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${val}%` }}
                          transition={{ duration: 0.8, ease: 'easeOut' }}
                          className={`h-full rounded-full ${val >= 80 ? 'bg-[#1E7348]' : val >= 60 ? 'bg-[#D49A1A]' : 'bg-red-500'}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm">
                <h3 className="font-display text-[#101114] font-bold text-lg mb-4">Recommendations</h3>
                <ul className="space-y-3">
                  {result.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-3 text-[#525560] text-sm leading-relaxed">
                      <span className="w-6 h-6 flex-shrink-0 bg-[#EDE5F5] text-[#6D28D9] rounded-full flex items-center justify-center text-xs font-bold">{i + 1}</span>
                      {rec}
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
