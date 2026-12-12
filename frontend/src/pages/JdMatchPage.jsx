import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';
import CompanySearchCombobox from '../components/common/CompanySearchCombobox';

export default function JdMatchPage() {
  const [cvText, setCvText] = useState('');
  const [jd, setJd] = useState('');
  const [skills, setSkills] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [openPositions, setOpenPositions] = useState([]);
  const [fetchingJd, setFetchingJd] = useState(false);
  const [jdMeta, setJdMeta] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const clean = (company || '').trim();
    if (!clean) {
      setOpenPositions([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/features/positions', {
          params: { company: clean, cv_text: cvText.slice(0, 1200) },
          timeout: 8000,
        });
        setOpenPositions(Array.isArray(res.data?.positions) ? res.data.positions : []);
      } catch {
        setOpenPositions([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [company, cvText]);

  const handleFetchLiveJd = async () => {
    if (!company.trim()) {
      setError('Type or select a company name first.');
      return;
    }
    setFetchingJd(true);
    setError('');
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const res = await api.get('/features/live-jd', {
        params: { company: company.trim(), role: role.trim() || 'Software Engineer' },
      });
      setJd(res.data.jd_text || '');
      setJdMeta(res.data);
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setFetchingJd(false);
    }
  };

  const handleMatch = async () => {
    if (!cvText.trim() || (!jd.trim() && !company.trim())) {
      setError('Please provide your CV text and either paste a Job Description or type a target company.');
      return;
    }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const res = await api.post('/features/jd-match', {
        cv_text: cvText,
        job_description: jd,
        target_company: company.trim(),
        target_role: role.trim() || 'Software Engineer',
        candidate_skills: skills.split(',').map(s => s.trim()).filter(Boolean),
      });
      setResult(res.data);
      if (res.data?.jd_context) setJdMeta(res.data.jd_context);
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setLoading(false);
    }
  };

  const matchColor = (pct) => pct >= 75 ? 'text-[#1E7348]' : pct >= 50 ? 'text-[#9A6E04]' : 'text-red-600';
  const matchBg = (pct) => pct >= 75 ? 'bg-[#1E7348]' : pct >= 50 ? 'bg-[#D49A1A]' : 'bg-red-500';

  return (
    <div className="min-h-screen bg-[#FBF6EF] pt-10 pb-20 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto">
        <EditorialPageHeader
          badge="Worldwide Live JD Matching"
          badgeBg="#E3EDDF"
          badgeColor="#1E7348"
          title="Job Description Matcher"
          subtitle="Search any company worldwide, discover open roles, extract structured requirements with Gemini 2.5 Flash, and score your CV semantically."
        />

        {/* Dynamic Company + Position JD Loader */}
        <div className="bg-white border border-[#101114]/10 rounded-3xl p-5 mb-6 shadow-xs space-y-3">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-bold text-[#525560] uppercase tracking-wider mb-1.5">
                Target Company (Any Worldwide)
              </label>
              <CompanySearchCombobox
                value={company}
                onChange={setCompany}
                placeholder="Type any company (e.g. Stripe, Razorpay, Atlassian...)"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-bold text-[#525560] uppercase tracking-wider mb-1.5">
                Position / Role
              </label>
              <input
                type="text"
                list="jd-open-positions"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Type any role (e.g. Frontend Engineer, SDE Intern...)"
                className="w-full bg-white border border-[#101114]/14 rounded-xl px-3.5 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6]"
              />
              {openPositions.length > 0 && (
                <datalist id="jd-open-positions">
                  {openPositions.map((p, idx) => <option key={idx} value={p.title} />)}
                </datalist>
              )}
            </div>
            <button
              type="button"
              onClick={handleFetchLiveJd}
              disabled={fetchingJd}
              className="px-5 py-2.5 rounded-full bg-[#E7EDFF] hover:bg-[#3569F6] text-[#3569F6] hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              {fetchingJd ? 'Fetching Live JD…' : 'Fetch Live Company JD'}
            </button>
          </div>

          {openPositions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold text-[#525560] mr-1">Discovered roles:</span>
              {openPositions.slice(0, 6).map((pos, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setRole(pos.title);
                    if (pos.jd_text) setJd(pos.jd_text);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FBF6EF] hover:bg-[#E7EDFF] border border-[#101114]/10 text-[#101114] font-medium cursor-pointer transition-colors"
                >
                  {pos.title} ({pos.match_pct}%)
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-5 mb-6">
          <motion.div
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0, transition: { delay: 0.08 } }}
            className="bg-white border border-[#101114]/10 rounded-3xl p-6 shadow-sm"
          >
            <label className="block text-sm font-bold text-[#101114] mb-3">Your Resume / CV Text</label>
            <textarea
              rows={10}
              value={cvText}
              onChange={e => setCvText(e.target.value)}
              placeholder="Paste your full resume text here..."
              className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] placeholder-[#787B87] text-sm resize-none focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
            />
            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#525560] mb-2">Your Skills (optional, comma-separated)</label>
              <input
                type="text"
                value={skills}
                onChange={e => setSkills(e.target.value)}
                placeholder="Auto-extracted from CV if blank, or list Python, React, SQL..."
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-4 py-2.5 text-[#101114] placeholder-[#787B87] text-xs focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
              />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0, transition: { delay: 0.12 } }}
            className="bg-white border border-[#101114]/10 rounded-3xl p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <label className="block text-sm font-bold text-[#101114]">Job Description</label>
              {jdMeta && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E3EDDF] text-[#1E7348]">
                  {jdMeta.jd_source} {jdMeta.jd_title ? `· ${jdMeta.jd_title}` : ''}
                </span>
              )}
            </div>
            <textarea
              rows={14}
              value={jd}
              onChange={e => setJd(e.target.value)}
              placeholder="Click 'Fetch Live Company JD' above or paste any Job Description here..."
              className="w-full h-[calc(100%-2.5rem)] bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] placeholder-[#787B87] text-sm resize-none focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all"
            />
          </motion.div>
        </div>

        {error && <p className="text-red-600 text-xs font-semibold mb-4 text-center">{error}</p>}

        <div className="flex justify-center mb-8">
          <button
            onClick={handleMatch}
            disabled={loading}
            className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-10 py-4 rounded-full shadow-[0_12px_28px_rgba(16,17,20,0.16)] transition-all text-base disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <><span className="animate-spin inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full" /> Analyzing Semantic Match...</>
            ) : 'Match My Resume to JD'}
          </button>
        </div>

        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
              <div className="bg-white border border-[#101114]/10 rounded-3xl p-8 text-center shadow-sm">
                <p className="text-[#525560] text-sm font-semibold mb-2">Overall JD Match Score</p>
                <p className={`font-display text-6xl sm:text-7xl font-extrabold mb-2 ${matchColor(result.match_percentage)}`}>{result.match_percentage}%</p>
                <div className="max-w-sm mx-auto h-3 bg-[#F5F3EF] rounded-full overflow-hidden mt-4">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${result.match_percentage}%` }}
                    transition={{ duration: 1.2, ease: 'easeOut' }}
                    className={`h-full rounded-full ${matchBg(result.match_percentage)}`}
                  />
                </div>
                <p className="text-[#525560] text-xs mt-3">
                  Skill Match: {result.skill_match_pct ?? result.match_percentage}% · Keyword Overlap: {result.keyword_overlap_percentage}% · Engine: {result.engine || 'semantic'}
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div className="bg-[#E3EDDF]/50 border border-[#1E7348]/20 rounded-3xl p-6">
                  <h3 className="font-display text-[#1E7348] font-bold text-base mb-4">Matching Skills ({result.matching_skills.length})</h3>
                  <div className="flex flex-wrap gap-2">
                    {result.matching_skills.length > 0 ? result.matching_skills.map((s, i) => (
                      <span key={i} className="px-3 py-1 bg-white text-[#1E7348] text-xs font-semibold rounded-full border border-[#1E7348]/25">✓ {s}</span>
                    )) : <p className="text-[#525560] text-sm">No exact matches found.</p>}
                  </div>
                </div>
                <div className="bg-[#F8DCC7]/40 border border-[#C2561A]/20 rounded-3xl p-6">
                  <h3 className="font-display text-[#C2561A] font-bold text-base mb-4">Missing Skills ({result.missing_skills.length})</h3>
                  <div className="flex flex-wrap gap-2">
                    {result.missing_skills.length > 0 ? result.missing_skills.map((s, i) => (
                      <span key={i} className="px-3 py-1 bg-white text-[#9A3412] text-xs font-semibold rounded-full border border-[#C2561A]/25">+ {s}</span>
                    )) : <p className="text-[#525560] text-sm">No missing required skills!</p>}
                  </div>
                </div>
              </div>

              {result.jd_context?.interview_rounds?.length > 0 && (
                <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 shadow-sm">
                  <h3 className="font-display text-[#101114] font-bold text-base mb-3">Expected Interview Rounds for This Posting</h3>
                  <div className="flex flex-wrap gap-2">
                    {result.jd_context.interview_rounds.map((rnd, i) => (
                      <span key={i} className="px-3 py-1 rounded-full bg-[#EDE5F5] text-[#6D28D9] text-xs font-semibold">
                        {rnd}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {result.requirement_matches?.length > 0 && (
                <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 shadow-sm">
                  <h3 className="font-display text-[#101114] font-bold text-base mb-3">Requirement Evidence Breakdown</h3>
                  <div className="space-y-2.5">
                    {result.requirement_matches.map((req, idx) => (
                      <div key={idx} className="p-3 rounded-2xl bg-[#FBF6EF]/60 border border-[#101114]/8 flex flex-wrap justify-between items-start gap-2">
                        <div className="flex-1 min-w-[200px]">
                          <p className="text-xs font-bold text-[#101114]">{req.requirement}</p>
                          {req.best_bullet && (
                            <p className="text-[11px] text-[#525560] mt-1 italic">Matched evidence: "{req.best_bullet}"</p>
                          )}
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${req.matched ? 'bg-[#E3EDDF] text-[#1E7348]' : 'bg-[#F8DCC7] text-[#C2561A]'}`}>
                          {req.score}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 shadow-sm">
                <h3 className="font-display text-[#101114] font-bold text-base mb-3">Improvement Suggestions</h3>
                <ul className="space-y-2">
                  {result.suggestions.map((sug, i) => (
                    <li key={i} className="text-[#525560] text-sm flex items-start gap-2">
                      <span className="text-[#3569F6] font-bold">→</span> {sug}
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
