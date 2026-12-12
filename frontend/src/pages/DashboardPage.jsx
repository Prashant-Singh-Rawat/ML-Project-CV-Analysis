import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { motion } from 'framer-motion';
import {
  FiArrowLeft,
  FiAward,
  FiCompass,
  FiEdit3,
  FiPrinter,
  FiTarget,
  FiTrendingUp,
  FiClock,
} from 'react-icons/fi';
import Dashboard from '../components/Dashboard';

export default function DashboardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState(null);

  const result = location.state?.analysisData || location.state?.result || null;

  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem('tonycv_user') || 'null');
    } catch {
      return null;
    }
  })();

  useEffect(() => {
    if (!result) {
      navigate('/analyze', { replace: true });
    }
  }, [result, navigate]);

  useEffect(() => {
    api
      .get('/metrics')
      .then((res) => {
        if (res.data) setMetrics(res.data);
      })
      .catch(() => {});
  }, []);

  if (!result) return null;

  const quickTools = [
    { label: 'ATS Checker', to: '/ats-score', icon: FiAward },
    { label: 'AI Rewrite', to: '/ai-rewrite', icon: FiEdit3 },
    { label: 'JD Matcher', to: '/jd-match', icon: FiTarget },
    { label: 'Skill Gap', to: '/skill-gap', icon: FiTrendingUp },
    { label: 'Career Roadmap', to: '/career-roadmap', icon: FiCompass },
    { label: 'History', to: '/resume-history', icon: FiClock },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="min-h-screen bg-[#FBF6EF] pt-8 pb-16 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top SaaS Welcome & Quick-Access Toolbar */}
        <div className="rounded-3xl bg-white border border-[#101114]/10 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#E7EDFF] text-[#3569F6] text-[11px] font-bold uppercase tracking-wider">
                Live AI Report
              </span>
              {result.hiring_analysis?.best_fit_role && (
                <span className="text-xs font-semibold text-[#525560]">
                  Best-Fit Role: <strong className="text-[#101114]">{result.hiring_analysis.best_fit_role}</strong>
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#101114]">
              {user?.name ? `Welcome back, ${user.name}` : 'Your Resume Intelligence Report'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {quickTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.to}
                  to={tool.to}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#F5F3EF] hover:bg-[#E7EDFF] text-xs font-semibold text-[#101114] transition-colors"
                >
                  <Icon size={13} className="text-[#3569F6]" aria-hidden="true" />
                  <span>{tool.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#101114] hover:bg-[#3569F6] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <FiPrinter size={13} aria-hidden="true" />
              <span>Export / Print</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/analyze')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#101114]/12 bg-white hover:bg-[#F5F3EF] text-xs font-semibold text-[#101114] transition-colors cursor-pointer"
            >
              <FiArrowLeft size={13} aria-hidden="true" />
              <span>New Scan</span>
            </button>
          </div>
        </div>

        {/* Core Backend-Powered Dashboard */}
        <Dashboard result={result} metrics={metrics} onBack={() => navigate('/analyze')} />
      </div>
    </motion.div>
  );
}
