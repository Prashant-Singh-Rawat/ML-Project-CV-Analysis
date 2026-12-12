import React, { useState } from 'react';
import { motion } from 'framer-motion';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';

const ROLES = ['Software Engineer', 'Data Scientist', 'ML Engineer', 'Frontend Developer', 'Full Stack Developer'];

export default function SkillGapPage() {
  const [role, setRole] = useState('Data Scientist');
  const [candidateSkills, setCandidateSkills] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAnalyze = async () => {
    if (!candidateSkills.trim()) { setError('Please enter your skills.'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const params = new URLSearchParams({ target_role: role, candidate_skills: candidateSkills });
      const res = await api.get(`/features/skill-gap-recommendations?${params.toString()}`);
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || classifyError(err));
    } finally {
      setLoading(false);
    }
  };

  const completePct = result ? Math.round((result.acquired_skills.length / result.required_skills.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#FBF6EF] pt-10 pb-20 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <EditorialPageHeader
          badge="Skill Intelligence"
          badgeBg="#E3EDDF"
          badgeColor="#1E7348"
          title="Skill Gap & Learning Recommendations"
          subtitle="Discover what skills you need to acquire and get curated learning resources to bridge the gap."
        />

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.08 } }}
          className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm mb-6"
        >
          <div className="grid sm:grid-cols-2 gap-5 mb-5">
            <div>
              <label className="block text-sm font-semibold text-[#101114] mb-2">Target Role</label>
              <select
                value={role}
                onChange={e => setRole(e.target.value)}
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] text-sm focus:outline-none focus:border-[#3569F6]"
              >
                {ROLES.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#101114] mb-2">Your Current Skills</label>
              <input
                type="text"
                value={candidateSkills}
                onChange={e => setCandidateSkills(e.target.value)}
                placeholder="Python, SQL, Pandas..."
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] placeholder-[#787B87] text-sm focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
              />
            </div>
          </div>
          {error && <p className="text-red-600 text-xs font-semibold mb-3">{error}</p>}
          <div className="flex justify-end">
            <button
              onClick={handleAnalyze}
              disabled={loading}
              className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-8 py-3.5 rounded-full shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Analyzing...</> : 'Analyze Skill Gap'}
            </button>
          </div>
        </motion.div>

        {result && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
            <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-display text-[#101114] font-bold text-lg">Role Readiness</h3>
                <span className={`font-display text-2xl font-extrabold ${completePct >= 80 ? 'text-[#1E7348]' : completePct >= 50 ? 'text-[#9A6E04]' : 'text-red-600'}`}>{completePct}%</span>
              </div>
              <div className="h-3 bg-[#F5F3EF] rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${completePct}%` }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                  className={`h-full rounded-full ${completePct >= 80 ? 'bg-[#1E7348]' : completePct >= 50 ? 'bg-[#D49A1A]' : 'bg-red-500'}`}
                />
              </div>
              <p className="text-[#525560] text-xs mt-2.5">{result.acquired_skills.length} of {result.required_skills.length} required skills acquired for {result.target_role}</p>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div className="bg-[#E3EDDF]/50 border border-[#1E7348]/20 rounded-3xl p-6">
                <h3 className="font-display text-[#1E7348] font-bold text-sm mb-4 uppercase tracking-wide">Skills You Have</h3>
                <div className="flex flex-wrap gap-2">
                  {result.acquired_skills.length > 0
                    ? result.acquired_skills.map((s, i) => (
                        <span key={i} className="px-3 py-1.5 bg-white text-[#1E7348] text-xs font-semibold rounded-full border border-[#1E7348]/25">✓ {s}</span>
                      ))
                    : <p className="text-[#525560] text-sm">None matched yet.</p>}
                </div>
              </div>
              <div className="bg-[#F8DCC7]/45 border border-[#C2561A]/20 rounded-3xl p-6">
                <h3 className="font-display text-[#C2561A] font-bold text-sm mb-4 uppercase tracking-wide">Skills to Acquire</h3>
                <div className="flex flex-wrap gap-2">
                  {result.missing_skills.length > 0
                    ? result.missing_skills.map((s, i) => (
                        <span key={i} className="px-3 py-1.5 bg-white text-[#9A3412] text-xs font-semibold rounded-full border border-[#C2561A]/25">+ {s}</span>
                      ))
                    : <p className="text-[#1E7348] text-sm font-bold">You have all the required skills!</p>}
                </div>
              </div>
            </div>

            {result.recommendations.length > 0 && (
              <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm">
                <h3 className="font-display text-[#101114] font-bold text-lg mb-5">Curated Learning Resources</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {result.recommendations.map((rec, i) => (
                    <motion.a
                      key={i}
                      href={rec.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0, transition: { delay: i * 0.06 } }}
                      className="group flex items-start gap-4 bg-[#FBF6EF]/60 hover:bg-[#E7EDFF]/50 border border-[#101114]/10 hover:border-[#3569F6]/30 rounded-2xl p-4 transition-all"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#E7EDFF] flex items-center justify-center text-[#3569F6] font-bold text-sm flex-shrink-0">
                        {rec.skill.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[#101114] font-bold text-sm mb-0.5">{rec.skill}</p>
                        <p className="text-[#525560] text-xs mb-1">{rec.provider}</p>
                        <p className="text-[#3569F6] text-xs font-semibold truncate group-hover:underline">{rec.url}</p>
                      </div>
                    </motion.a>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
