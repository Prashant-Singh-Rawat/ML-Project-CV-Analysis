import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiArrowRight, FiClock } from 'react-icons/fi';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('tonycv_user'));
  } catch {
    return null;
  }
}

function formatDate(value) {
  if (!value) return 'Unknown date';
  return new Date(value).toLocaleString();
}

function SkillList({ title, items, tone }) {
  const color =
    tone === 'good'
      ? 'bg-[#E3EDDF] text-[#1E7348] border-[#1E7348]/25'
      : 'bg-[#F8DCC7]/60 text-[#9A3412] border-[#C2561A]/25';
  return (
    <div>
      <h3 className="font-display text-sm font-bold text-[#101114] mb-3">{title}</h3>
      {items?.length ? (
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <span key={item} className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${color}`}>
              {item}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[#525560]">No changes detected.</p>
      )}
    </div>
  );
}

function SectionChange({ title, change }) {
  return (
    <div className="border border-[#101114]/10 rounded-2xl p-5 bg-white">
      <h3 className="font-display text-sm font-bold text-[#101114] mb-3">{title}</h3>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <p className="text-xs font-bold text-[#1E7348] mb-2">Added</p>
          {change?.added?.length ? (
            <ul className="space-y-1 text-sm text-[#525560]">
              {change.added.map((item) => (
                <li key={item}>+ {item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#787B87]">None</p>
          )}
        </div>
        <div>
          <p className="text-xs font-bold text-[#C2561A] mb-2">Removed</p>
          {change?.removed?.length ? (
            <ul className="space-y-1 text-sm text-[#525560]">
              {change.removed.map((item) => (
                <li key={item}>- {item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#787B87]">None</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResumeHistoryPage() {
  const user = getCurrentUser();
  const [versions, setVersions] = useState([]);
  const [baseId, setBaseId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    ensureBackendReady()
      .then((isReady) => {
        if (!isReady) throw new Error('Backend not ready');
        return api.get(`/resume-history/${user.id}`);
      })
      .then((res) => {
        const items = res.data?.versions || [];
        setVersions(items);
        if (items[1]) setBaseId(String(items[1].id));
        if (items[0]) setTargetId(String(items[0].id));
      })
      .catch(() => setError('Could not load resume history. Server may be warming up.'))
      .finally(() => setLoading(false));
  }, [user?.id]);

  const compareVersions = async () => {
    if (!baseId || !targetId || baseId === targetId) {
      setError('Select two different resume versions to compare.');
      return;
    }

    setError('');
    setComparison(null);
    setLoading(true);
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const res = await api.post('/resume-history/compare', {
        user_id: user.id,
        base_version_id: Number(baseId),
        target_version_id: Number(targetId),
      });
      setComparison(res.data);
    } catch {
      setError('Could not compare the selected versions.');
    } finally {
      setLoading(false);
    }
  };

  if (!user?.id) {
    return (
      <div className="min-h-screen bg-[#FBF6EF] px-4 py-16">
        <div className="max-w-2xl mx-auto bg-white border border-[#101114]/10 rounded-3xl shadow-sm p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E7EDFF] text-[#3569F6] flex items-center justify-center">
            <FiClock size={24} aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-extrabold text-[#101114]">Resume Version History</h1>
          <p className="text-[#525560] text-sm max-w-md mx-auto">
            Sign in from the top navbar to save your resume analyses, track ATS score progress, and compare versions side by side.
          </p>
          <div className="pt-2">
            <Link
              to="/analyze"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-sm font-semibold transition-colors"
            >
              <span>Analyze a Resume</span>
              <FiArrowRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBF6EF] px-4 sm:px-6 lg:px-8 py-10 pb-20">
      <div className="max-w-6xl mx-auto">
        <EditorialPageHeader
          badge="Progress Tracking"
          badgeBg="#E7EDFF"
          badgeColor="#3569F6"
          title="Resume Version History"
          subtitle="Compare saved resume analyses to track ATS score, skill, and section improvements over time."
        />

        {error && (
          <div role="alert" className="mb-5 bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-3 text-sm font-semibold">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-white border border-[#101114]/10 rounded-3xl shadow-sm p-6">
            <h2 className="font-display text-lg font-bold text-[#101114] mb-4">Saved Analyses</h2>
            {loading && !versions.length ? (
              <p className="text-sm text-[#525560]">Loading history...</p>
            ) : versions.length ? (
              <div className="space-y-3">
                {versions.map((version) => (
                  <div key={version.id} className="border border-[#101114]/10 bg-[#FBF6EF]/50 rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-sm text-[#101114]">{version.resume_name}</p>
                        <p className="text-xs text-[#787B87]">{formatDate(version.created_at)}</p>
                      </div>
                      <span className="text-xs font-bold text-[#3569F6] bg-[#E7EDFF] px-2.5 py-1 rounded-full">
                        {Math.round(version.ats_score || 0)}
                      </span>
                    </div>
                    <p className="text-xs text-[#525560] mt-3">
                      {version.skills?.slice(0, 5).join(', ') || 'No skills captured'}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F5F3EF] p-5 text-center space-y-3">
                <p className="text-sm text-[#525560]">
                  No saved analyses yet. Upload and analyze a resume to create your first version.
                </p>
                <Link
                  to="/analyze"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3569F6] hover:underline"
                >
                  <span>Go to Analyzer</span>
                  <FiArrowRight size={13} />
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white border border-[#101114]/10 rounded-3xl shadow-sm p-6">
              <h2 className="font-display text-lg font-bold text-[#101114] mb-4">Compare Versions</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#525560] uppercase mb-2">Older version</label>
                  <select
                    value={baseId}
                    onChange={(e) => setBaseId(e.target.value)}
                    className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-3 py-2.5 text-sm text-[#101114]"
                  >
                    <option value="">Select version</option>
                    {versions.map((version) => (
                      <option key={version.id} value={version.id}>
                        {version.resume_name} - {formatDate(version.created_at)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525560] uppercase mb-2">Newer version</label>
                  <select
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-3 py-2.5 text-sm text-[#101114]"
                  >
                    <option value="">Select version</option>
                    {versions.map((version) => (
                      <option key={version.id} value={version.id}>
                        {version.resume_name} - {formatDate(version.created_at)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={compareVersions}
                disabled={loading || versions.length < 2}
                className="mt-5 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold text-sm px-6 py-3 rounded-full disabled:opacity-50 transition-colors cursor-pointer"
              >
                Compare Selected Versions
              </button>
            </div>

            {comparison && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                <div className="bg-white border border-[#101114]/10 rounded-3xl shadow-sm p-6">
                  <div className="grid md:grid-cols-3 gap-4 items-center">
                    <div>
                      <p className="text-xs font-semibold text-[#525560] uppercase">Older Score</p>
                      <p className="font-display text-4xl font-extrabold text-[#101114]">
                        {Math.round(comparison.base_version.ats_score || 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#525560] uppercase">Difference</p>
                      <p
                        className={`font-display text-4xl font-extrabold ${
                          comparison.score_delta >= 0 ? 'text-[#1E7348]' : 'text-red-600'
                        }`}
                      >
                        {comparison.score_delta > 0 ? '+' : ''}
                        {comparison.score_delta}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#525560] uppercase">Newer Score</p>
                      <p className="font-display text-4xl font-extrabold text-[#101114]">
                        {Math.round(comparison.target_version.ats_score || 0)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-5 text-sm text-[#525560] bg-[#F5F3EF] rounded-2xl p-4">
                    {comparison.summary}
                  </p>
                </div>

                <div className="grid md:grid-cols-2 gap-5 bg-white border border-[#101114]/10 rounded-3xl shadow-sm p-6">
                  <SkillList title="Added Skills" items={comparison.added_skills} tone="good" />
                  <SkillList title="Removed Skills" items={comparison.removed_skills} tone="bad" />
                </div>

                <SectionChange title="Projects" change={comparison.section_changes?.projects} />
                <SectionChange title="Experience" change={comparison.section_changes?.experience} />
                <SectionChange title="Certifications" change={comparison.section_changes?.certifications} />
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
