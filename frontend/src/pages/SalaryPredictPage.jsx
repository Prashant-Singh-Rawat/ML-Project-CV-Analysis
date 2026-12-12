import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';

const ROLES = ['Software Engineer', 'Data Scientist', 'ML Engineer', 'Frontend Developer', 'Full Stack Developer', 'DevOps Engineer'];
const LOCATIONS = ['Bangalore', 'San Francisco', 'New York', 'London', 'Remote', 'Mumbai', 'Hyderabad'];

export default function SalaryPredictPage() {
  const [skills, setSkills] = useState('');
  const [role, setRole] = useState('Software Engineer');
  const [location, setLocation] = useState('Bangalore');
  const [expYears, setExpYears] = useState(2);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handlePredict = async () => {
    if (!skills.trim()) { setError('Please enter at least a few skills.'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const res = await api.post('/features/salary-predict', {
        skills: skills.split(',').map(s => s.trim()).filter(Boolean),
        role,
        location,
        experience_years: parseInt(expYears, 10),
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
      <div className="max-w-3xl mx-auto">
        <EditorialPageHeader
          badge="Salary Intelligence"
          badgeBg="#FAF3D3"
          badgeColor="#9A6E04"
          title="Salary Prediction"
          subtitle="Estimate your market salary range based on your skills, role, location, and experience."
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
              <label className="block text-sm font-semibold text-[#101114] mb-2">Location</label>
              <select
                value={location}
                onChange={e => setLocation(e.target.value)}
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] text-sm focus:outline-none focus:border-[#3569F6]"
              >
                {LOCATIONS.map(l => <option key={l}>{l}</option>)}
              </select>
            </div>
          </div>

          <div className="mb-5">
            <label className="block text-sm font-semibold text-[#101114] mb-2">
              Years of Experience: <span className="text-[#3569F6] font-extrabold">{expYears}</span>
            </label>
            <input
              type="range"
              min={0}
              max={15}
              value={expYears}
              onChange={e => setExpYears(e.target.value)}
              className="w-full accent-[#3569F6]"
            />
            <div className="flex justify-between text-xs text-[#787B87] mt-1">
              <span>0 yrs (Fresher)</span>
              <span>15+ yrs (Expert)</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#101114] mb-2">Your Skills (comma-separated)</label>
            <input
              type="text"
              value={skills}
              onChange={e => setSkills(e.target.value)}
              placeholder="Python, Machine Learning, TensorFlow, SQL, Docker..."
              className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-5 py-3.5 text-[#101114] placeholder-[#787B87] text-sm focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
            />
          </div>

          {error && <p className="text-red-600 text-xs mt-3 font-semibold">{error}</p>}

          <div className="flex justify-end mt-6">
            <button
              onClick={handlePredict}
              disabled={loading}
              className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-8 py-3.5 rounded-full shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Predicting...</>
              ) : 'Predict My Salary'}
            </button>
          </div>
        </motion.div>

        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="bg-[#FAF3D3]/60 border border-[#D49A1A]/25 rounded-3xl p-8 text-center shadow-sm">
                <p className="text-[#525560] text-sm font-semibold mb-3">Estimated Salary Range</p>
                <p className="font-display text-4xl sm:text-5xl font-extrabold text-[#101114] mb-2">{result.predicted_range}</p>
                <p className="text-[#525560] text-sm mb-1">Per Annum</p>
                <div className="inline-flex items-center gap-2 bg-white border border-[#101114]/10 rounded-full px-4 py-2 mt-4">
                  <span className="text-[#525560] text-xs">Market Median:</span>
                  <span className="text-[#101114] font-bold text-sm">{result.average_market_median}</span>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    result.confidence === 'High' ? 'bg-[#E3EDDF] text-[#1E7348]' : 'bg-[#FAF3D3] text-[#9A6E04]'
                  }`}>
                    {result.confidence} Confidence
                  </span>
                </div>
                <p className="text-[#787B87] text-xs mt-5">
                  * Estimated ranges are based on aggregated market data and may vary.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
