import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';

const ROLES = ['Software Engineer', 'Data Scientist', 'ML Engineer', 'Frontend Developer', 'Backend Developer', 'Full Stack Developer', 'DevOps Engineer'];
const EXP_LEVELS = ['fresher', 'experienced', 'highly_experienced'];

export default function CareerRoadmapPage() {
  const [skills, setSkills] = useState('');
  const [role, setRole] = useState('Data Scientist');
  const [expLevel, setExpLevel] = useState('fresher');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async () => {
    if (!skills.trim()) { setError('Please enter your current skills.'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const res = await api.post('/features/roadmap', {
        current_skills: skills.split(',').map(s => s.trim()).filter(Boolean),
        desired_role: role,
        experience_level: expLevel,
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
          badge="Career Planning"
          badgeBg="#E7EDFF"
          badgeColor="#3569F6"
          title="Interactive Career Roadmap"
          subtitle="Get a personalized, step-by-step career roadmap based on your skills and desired role."
        />

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.08 } }}
          className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm mb-8"
        >
          <div className="grid md:grid-cols-2 gap-5 mb-5">
            <div>
              <label className="block text-sm font-semibold text-[#101114] mb-2">Desired Role</label>
              <select
                value={role}
                onChange={e => setRole(e.target.value)}
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] text-sm focus:outline-none focus:border-[#3569F6] transition-all"
              >
                {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#101114] mb-2">Experience Level</label>
              <select
                value={expLevel}
                onChange={e => setExpLevel(e.target.value)}
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] text-sm focus:outline-none focus:border-[#3569F6] transition-all"
              >
                {EXP_LEVELS.map(e => <option key={e} value={e}>{e.replace('_', ' ')}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#101114] mb-2">Your Current Skills (comma-separated)</label>
            <input
              type="text"
              value={skills}
              onChange={e => setSkills(e.target.value)}
              placeholder="e.g. Python, SQL, Git, React, Machine Learning..."
              className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-5 py-3.5 text-[#101114] placeholder-[#787B87] text-sm focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
            />
          </div>
          {error && <p className="text-red-600 text-xs mt-3 font-semibold">{error}</p>}
          <div className="flex justify-end mt-6">
            <button
              onClick={handleGenerate}
              disabled={loading}
              className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-8 py-3.5 rounded-full shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Generating...</>
              ) : 'Generate My Roadmap'}
            </button>
          </div>
        </motion.div>

        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="text-center mb-8">
                <span className="inline-block bg-[#E7EDFF] text-[#3569F6] text-sm font-bold px-6 py-2 rounded-full border border-[#3569F6]/20">
                  Estimated Timeline: {result.estimated_timeline}
                </span>
              </div>

              <div className="relative">
                <div className="absolute left-7 top-0 bottom-0 w-0.5 bg-[#101114]/10" />
                <div className="space-y-6">
                  {result.roadmap.map((step, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -16 }}
                      animate={{ opacity: 1, x: 0, transition: { delay: i * 0.08 } }}
                      className="relative flex gap-6"
                    >
                      <div className={`flex-shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center text-sm font-bold shadow-sm z-10 border ${
                        step.completed
                          ? 'bg-[#1E7348] border-[#1E7348] text-white'
                          : 'bg-white border-[#101114]/12 text-[#101114]'
                      }`}>
                        {step.completed ? '✓' : `0${step.step}`}
                      </div>

                      <div className={`flex-1 rounded-3xl p-6 border shadow-sm transition-all ${
                        step.completed
                          ? 'bg-[#E3EDDF]/40 border-[#1E7348]/25'
                          : 'bg-white border-[#101114]/10'
                      }`}>
                        <div className="flex items-start justify-between mb-3">
                          <h3 className="font-display text-[#101114] font-bold text-lg">{step.title}</h3>
                          {step.completed && (
                            <span className="text-xs bg-[#E3EDDF] text-[#1E7348] px-2.5 py-0.5 rounded-full font-bold">Completed ✓</span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 mb-3">
                          {step.required_skills.map((sk, j) => {
                            const acquired = step.acquired_skills.includes(sk);
                            return (
                              <span key={j} className={`px-3 py-1 text-xs font-semibold rounded-full border ${
                                acquired
                                  ? 'bg-[#E3EDDF] text-[#1E7348] border-[#1E7348]/25'
                                  : 'bg-[#F5F3EF] text-[#525560] border-[#101114]/8'
                              }`}>
                                {acquired ? '✓ ' : ''}{sk}
                              </span>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-[#3569F6] font-semibold">
                          <span>Resource:</span>
                          <span>{step.learning_resource}</span>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
