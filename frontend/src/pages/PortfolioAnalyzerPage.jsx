import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';

export default function PortfolioAnalyzerPage() {
  const [form, setForm] = useState({ github_url: '', linkedin_url: '', leetcode_user: '', codeforces_user: '', hackerrank_user: '' });
  const [githubResult, setGithubResult] = useState(null);
  const [portfolioResult, setPortfolioResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleAnalyze = async () => {
    if (!form.github_url && !form.leetcode_user && !form.linkedin_url) {
      setError('Please provide at least a GitHub URL or LeetCode username.');
      return;
    }
    setError('');
    setLoading(true);
    setGithubResult(null);
    setPortfolioResult(null);

    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }

      const [githubRes, portfolioRes] = await Promise.all([
        form.github_url
          ? api.post('/features/github-stats', { github_url: form.github_url })
          : Promise.resolve(null),
        api.post('/features/portfolio-analyze', form),
      ]);

      if (githubRes) setGithubResult(githubRes.data);
      if (portfolioRes) setPortfolioResult(portfolioRes.data);
    } catch (err) {
      setError(err.response?.data?.detail || classifyError(err));
    } finally {
      setLoading(false);
    }
  };

  const fields = [
    { key: 'github_url', label: 'GitHub Profile URL', placeholder: 'https://github.com/username' },
    { key: 'linkedin_url', label: 'LinkedIn Profile URL', placeholder: 'https://linkedin.com/in/username' },
    { key: 'leetcode_user', label: 'LeetCode Username', placeholder: 'leetcode_username' },
    { key: 'codeforces_user', label: 'Codeforces Handle', placeholder: 'cf_handle' },
    { key: 'hackerrank_user', label: 'HackerRank Username', placeholder: 'hr_username' },
  ];

  return (
    <div className="min-h-screen bg-[#FBF6EF] pt-10 pb-20 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <EditorialPageHeader
          badge="Portfolio Analysis"
          badgeBg="#E7EDFF"
          badgeColor="#3569F6"
          title="Portfolio Analyzer"
          subtitle="Connect your developer profiles for a holistic evaluation of your technical presence."
        />

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.08 } }}
          className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm mb-6"
        >
          <div className="grid sm:grid-cols-2 gap-4 mb-5">
            {fields.map(f => (
              <div key={f.key}>
                <label className="block text-xs font-semibold text-[#525560] mb-2">{f.label}</label>
                <input
                  type="text"
                  value={form[f.key]}
                  onChange={e => handleChange(f.key, e.target.value)}
                  placeholder={f.placeholder}
                  className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-4 py-3 text-[#101114] placeholder-[#787B87] text-sm focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
                />
              </div>
            ))}
          </div>
          {error && <p className="text-red-600 text-xs font-semibold mb-3">{error}</p>}
          <div className="flex justify-end">
            <button
              onClick={handleAnalyze}
              disabled={loading}
              className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-8 py-3.5 rounded-full shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Analyzing...</> : 'Analyze Portfolio'}
            </button>
          </div>
        </motion.div>

        <AnimatePresence>
          {githubResult && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-5">
              <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <h3 className="font-display text-[#101114] font-bold text-lg">GitHub Profile — @{githubResult.username}</h3>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-2xl font-extrabold text-[#3569F6]">{githubResult.developer_score}</span>
                    <span className="text-[#525560] text-xs font-semibold">/100 Score</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
                  {[
                    { label: 'Repositories', value: githubResult.total_repositories },
                    { label: 'Total Commits', value: githubResult.total_commits },
                    { label: 'Pull Requests', value: githubResult.pull_requests_count },
                    { label: 'Issues Resolved', value: githubResult.issues_resolved },
                    { label: 'Stars Received', value: githubResult.stars_received },
                    { label: 'Forks Created', value: githubResult.forks_created },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-[#F5F3EF] border border-[#101114]/8 rounded-2xl p-4 text-center">
                      <p className="font-display text-[#101114] font-extrabold text-xl">{value}</p>
                      <p className="text-[#525560] text-xs mt-1">{label}</p>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#525560] mb-3 uppercase tracking-wider">Language Distribution</p>
                  {Object.entries(githubResult.languages_distribution).map(([lang, pct]) => (
                    <div key={lang} className="mb-2.5">
                      <div className="flex justify-between text-xs text-[#101114] mb-1 font-semibold">
                        <span>{lang}</span><span>{pct}%</span>
                      </div>
                      <div className="h-2 bg-[#F5F3EF] rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.8 }}
                          className="h-full rounded-full bg-[#3569F6]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {portfolioResult && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid md:grid-cols-3 gap-5">
              <div className="bg-[#E3EDDF]/50 border border-[#1E7348]/20 rounded-3xl p-5">
                <h4 className="font-display text-[#1E7348] font-bold text-sm mb-4">Strengths</h4>
                <ul className="space-y-2">
                  {portfolioResult.strengths.map((s, i) => <li key={i} className="text-[#525560] text-sm flex items-start gap-2"><span className="text-[#1E7348] mt-0.5 flex-shrink-0 font-bold">✓</span>{s}</li>)}
                </ul>
              </div>
              <div className="bg-[#F8DCC7]/45 border border-[#C2561A]/20 rounded-3xl p-5">
                <h4 className="font-display text-[#C2561A] font-bold text-sm mb-4">Areas to Improve</h4>
                <ul className="space-y-2">
                  {portfolioResult.weaknesses.map((s, i) => <li key={i} className="text-[#525560] text-sm flex items-start gap-2"><span className="text-[#C2561A] mt-0.5 flex-shrink-0 font-bold">!</span>{s}</li>)}
                </ul>
              </div>
              <div className="bg-[#E7EDFF]/60 border border-[#3569F6]/20 rounded-3xl p-5">
                <h4 className="font-display text-[#3569F6] font-bold text-sm mb-4">Recommendations</h4>
                <ul className="space-y-2">
                  {portfolioResult.recommendations.map((s, i) => <li key={i} className="text-[#525560] text-sm flex items-start gap-2"><span className="text-[#3569F6] mt-0.5 flex-shrink-0 font-bold">→</span>{s}</li>)}
                </ul>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
