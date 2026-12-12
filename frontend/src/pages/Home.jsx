import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import html2pdf from 'html2pdf.js';
import {
  FiCheck,
  FiArrowRight,
  FiEdit3,
  FiChevronDown,
  FiChevronUp,
  FiArrowLeft,
  FiUploadCloud,
  FiX,
  FiUser,
  FiUsers,
  FiAward,
  FiHeart,
  FiCamera,
  FiPlus,
  FiTrash2,
  FiStar,
  FiBriefcase,
} from 'react-icons/fi';

import api from '../services/api';
import { analyzeResume } from '../services/resumeAnalysis';
import { classifyError } from '../utils/errorClassifier';
import InputForm from '../components/InputForm';
import RegisterPopup from '../components/RegisterPopup';

import AnimatedHero from '../components/home/AnimatedHero';
import CurvedStatsSection from '../components/home/CurvedStatsSection';
import FeatureShowcase from '../components/home/FeatureShowcase';
import ResumePreview from '../components/home/ResumePreview';
import CareerSection from '../components/home/CareerSection';

import SoftwareEngineerTemplate from '../components/templates/SoftwareEngineerTemplate';
import DataScientistTemplate from '../components/templates/DataScientistTemplate';
import AcademicResearchTemplate from '../components/templates/AcademicResearchTemplate';
import HealthcareProfessionalTemplate from '../components/templates/HealthcareProfessionalTemplate';
import BusinessExecutiveTemplate from '../components/templates/BusinessExecutiveTemplate';
import CreativeDesignerTemplate from '../components/templates/CreativeDesignerTemplate';

const FALLBACK_COMPANIES = [
  'Google', 'Amazon', 'Microsoft', 'Meta', 'Apple',
  'Netflix', 'Infosys', 'TCS', 'Oracle', 'IBM', 'Adobe',
];

const TEMPLATE_COLORS = [
  { name: 'Royal Blue', value: '#3569F6' },
  { name: 'Sage Green', value: '#1E7348' },
  { name: 'Slate Ink',  value: '#101114' },
  { name: 'Violet',     value: '#6D28D9' },
  { name: 'Terracotta', value: '#C2561A' },
  { name: 'Teal',       value: '#0F766E' },
];

/* ─────────────────────────────────────────────
   LIVE RESUME SCANNER CONSOLE PREVIEW
───────────────────────────────────────────── */
function ResumeGraderScanner() {
  const [statusText, setStatusText] = useState('Initializing scan…');
  const [activeLight, setActiveLight] = useState(0);

  useEffect(() => {
    const steps = [
      { t: 0,    text: 'Uploading document format…',                              light: 0 },
      { t: 1500, text: 'Extracting text & scanning PDF entities…',                light: 1 },
      { t: 3000, text: 'Matching keywords & computing BERT similarity vectors…',  light: 2 },
      { t: 4500, text: 'Generating AI recommendations & hiring scoring matrix…',  light: 3 },
      { t: 6000, text: 'Ready for live analysis…',                                light: 3 },
    ];
    const timers = steps.map((s) =>
      setTimeout(() => {
        setStatusText(s.text);
        setActiveLight(s.light);
      }, s.t)
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  const lights = [
    { label: 'PDF Parse',   color: '#3569F6' },
    { label: 'NLP Scan',    color: '#6D28D9' },
    { label: 'AI Match',    color: '#1E7348' },
    { label: 'Score Build', color: '#C2561A' },
  ];

  return (
    <div className="flex flex-col items-center justify-center py-8 px-4 max-w-4xl mx-auto w-full">
      <div className="w-full flex flex-col md:flex-row items-stretch justify-center gap-6 mb-4">
        {/* LEFT: Grader Console */}
        <div
          className="w-full md:w-64 bg-[#101114] text-white rounded-3xl p-6 border border-white/10 shadow-xl flex flex-col justify-between items-center select-none relative overflow-hidden"
          style={{ minHeight: 310 }}
        >
          <div className="text-center w-full">
            <h4 className="font-bold text-xs tracking-[0.2em] text-[#93C5FD] uppercase font-mono mb-1">
              Resume Grader
            </h4>
            <div className="h-0.5 bg-white/10 w-3/4 mx-auto rounded" />
          </div>

          <div className="relative w-36 h-18 overflow-hidden flex items-end justify-center mt-4">
            <div className="absolute inset-0 border-t-8 border-l-8 border-r-8 border-white/10 rounded-t-full" />
            <div
              className="absolute inset-0 border-t-8 border-l-8 border-r-8 rounded-t-full"
              style={{
                backgroundImage: 'conic-gradient(from 180deg, #C2561A 0%, #D49A1A 25%, #2E8B57 50%)',
                clipPath: 'polygon(0% 100%, 0% 0%, 100% 0%, 100% 100%)',
                maskImage: 'linear-gradient(to top, transparent 10%, black 10%)',
              }}
            />
            <motion.div
              className="absolute bottom-0 left-1/2 w-1 bg-white rounded-full origin-bottom shadow-lg"
              style={{ height: 48, marginLeft: -2 }}
              animate={{ rotate: ['-70deg', '0deg', '58deg', '-35deg', '65deg'] }}
              transition={{ duration: 6, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
            />
            <div
              className="absolute bottom-0 left-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#3569F6]"
              style={{ marginLeft: -7, marginBottom: -7 }}
            />
          </div>

          <div className="text-center mt-2">
            <div className="font-display text-4xl font-extrabold text-white tabular-nums">86</div>
            <div className="text-white/60 text-[11px] font-semibold tracking-wider uppercase">
              Sample ATS Index
            </div>
          </div>

          <div className="w-full mt-4 space-y-2">
            {lights.map((l, i) => (
              <div key={l.label} className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 transition-opacity"
                  style={{
                    backgroundColor: l.color,
                    opacity: activeLight >= i ? 1 : 0.25,
                  }}
                />
                <span className="text-[11px] font-mono text-white/75">{l.label}</span>
                {activeLight >= i && (
                  <span className="ml-auto text-[10px] font-mono text-emerald-400">READY</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* CENTER: Scanning Sheet */}
        <div className="flex-1 relative flex flex-col items-center justify-center" style={{ minHeight: 310 }}>
          <div className="relative w-48 h-64 bg-white rounded-2xl shadow-lg border border-[#101114]/10 overflow-hidden select-none flex flex-col p-4 gap-2.5">
            <motion.div
              className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[#3569F6] to-transparent z-20"
              animate={{ top: ['8%', '92%', '8%'] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            />
            <div className="h-2.5 w-24 bg-[#101114] rounded mb-1" />
            <div className="h-1.5 w-16 bg-[#101114]/20 rounded" />
            {[28, 22, 26, 18, 24, 16, 20, 14, 19, 22].map((w, i) => (
              <div
                key={i}
                className="h-1.5 rounded"
                style={{
                  width: `${w * 3}px`,
                  backgroundColor: i % 3 === 0 ? 'rgba(53,105,246,0.22)' : 'rgba(16,17,20,0.09)',
                }}
              />
            ))}
            <div className="mt-auto flex justify-between items-center pt-2 border-t border-[#101114]/8">
              <span className="text-[9px] font-mono text-[#787B87]">PDF / NLP</span>
              <span className="bg-[#E3EDDF] text-[#1E7348] text-[9px] font-bold px-2 py-0.5 rounded-full">
                AI Ready
              </span>
            </div>
          </div>
          <div className="mt-3 text-xs text-[#525560] font-mono text-center px-4 max-w-xs">
            {statusText}
          </div>
        </div>

        {/* RIGHT: Diagnostic Dimensions */}
        <div className="w-full md:w-56 bg-[#F5F3EF] rounded-3xl p-5 border border-[#101114]/8 flex flex-col gap-3 select-none">
          <h4 className="font-bold text-xs tracking-[0.16em] text-[#3569F6] uppercase font-mono">
            AI Dimensions
          </h4>
          {[
            { label: 'Keyword Match',   val: 82, color: '#3569F6' },
            { label: 'Format Score',    val: 91, color: '#1E7348' },
            { label: 'Impact Phrases',  val: 74, color: '#6D28D9' },
            { label: 'ATS Readability', val: 88, color: '#C2561A' },
          ].map((s) => (
            <div key={s.label}>
              <div className="flex justify-between text-[11px] font-semibold text-[#101114] mb-1">
                <span>{s.label}</span>
                <span>{s.val}%</span>
              </div>
              <div className="h-1.5 bg-white rounded-full overflow-hidden border border-[#101114]/6">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: s.color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${s.val}%` }}
                  transition={{ duration: 1.1, ease: 'easeOut' }}
                />
              </div>
            </div>
          ))}
          <div className="mt-auto pt-3 border-t border-[#101114]/8">
            <div className="text-[10px] text-[#787B87] font-mono">TonyCV Semantic Engine</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   LIVE RESUME PREVIEW FOR SCRATCH WIZARD
───────────────────────────────────────────── */
function LiveResumePreview({ data, color, layout, photoEnabled, templateId }) {
  const tid = (templateId || '').toLowerCase().trim();

  let templateContent = null;
  if (tid === 'cascade' || tid === 'software-engineer') {
    templateContent = <SoftwareEngineerTemplate data={data} color={color} photoEnabled={photoEnabled} />;
  } else if (tid === 'cubic' || tid === 'data-scientist') {
    templateContent = <DataScientistTemplate data={data} color={color} photoEnabled={photoEnabled} />;
  } else if (tid === 'crisp' || tid === 'research-cv') {
    templateContent = <AcademicResearchTemplate data={data} color={color} photoEnabled={photoEnabled} />;
  } else if (tid === 'aria' || tid === 'healthcare') {
    templateContent = <HealthcareProfessionalTemplate data={data} color={color} photoEnabled={photoEnabled} />;
  } else if (tid === 'nexus' || tid === 'creative-designer') {
    templateContent = <CreativeDesignerTemplate data={data} color={color} photoEnabled={photoEnabled} />;
  } else if (tid === 'business-executive' || tid === 'apex') {
    templateContent = <BusinessExecutiveTemplate data={data} color={color} photoEnabled={photoEnabled} />;
  }

  if (templateContent) {
    return (
      <div
        id="live-resume-preview"
        className="bg-white rounded-2xl shadow-xl border border-[#101114]/10 overflow-hidden w-full h-full"
        style={{ minHeight: 520 }}
      >
        {templateContent}
      </div>
    );
  }

  return (
    <div
      id="live-resume-preview"
      className="bg-white rounded-2xl shadow-xl border border-[#101114]/10 overflow-hidden"
      style={{ fontFamily: "'Inter', sans-serif", minHeight: 520, fontSize: 11 }}
    >
      <div
        className="px-8 py-6 flex items-start gap-4"
        style={{ backgroundColor: `${color}12`, borderBottom: `3px solid ${color}` }}
      >
        {photoEnabled && (
          <div
            className="w-14 h-14 rounded-full bg-slate-200 border-2 flex items-center justify-center shrink-0 overflow-hidden"
            style={{ borderColor: color }}
          >
            {data.photoUrl ? (
              <img src={data.photoUrl} alt="profile" className="w-full h-full object-cover" />
            ) : (
              <FiUser size={24} style={{ color }} />
            )}
          </div>
        )}
        <div className="flex-1">
          <h1 className="font-black text-xl text-slate-900 leading-tight">{data.name || 'Your Name'}</h1>
          <p className="font-semibold text-sm mt-0.5" style={{ color }}>
            {data.profession || 'Job Title'}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-[10px] text-slate-500">
            {data.email && <span>{data.email}</span>}
            {data.phone && <span>{data.phone}</span>}
            {data.location && <span>{data.location}</span>}
            {data.linkedin && <span>{data.linkedin}</span>}
            {data.website && <span>{data.website}</span>}
          </div>
        </div>
      </div>

      <div className={`p-6 ${layout === 'Two columns' ? 'grid grid-cols-3 gap-6' : 'flex flex-col gap-4'}`}>
        <div
          className={layout === 'Two columns' ? 'col-span-1 space-y-4 border-r pr-4' : 'space-y-4'}
          style={{ borderColor: `${color}20` }}
        >
          <div>
            <h3 className="font-extrabold uppercase tracking-widest text-[9px] mb-2" style={{ color }}>
              Education
            </h3>
            <div className="space-y-3">
              {(data.education || []).map((edu, i) => (
                <div key={i} className="space-y-0.5">
                  <div className="font-bold text-slate-800">
                    {edu.degree || 'Degree'}
                    {edu.field ? ` in ${edu.field}` : ''}
                  </div>
                  <div className="text-slate-500 text-[10px]">{edu.school || 'School / Uni'}</div>
                  <div className="text-slate-400 font-mono text-[9px]">{edu.date || 'Year'}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-extrabold uppercase tracking-widest text-[9px] mb-2" style={{ color }}>
              Skills
            </h3>
            <div className="flex flex-wrap gap-1">
              {(data.skills || []).map((skill, i) => (
                <span key={i} className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-semibold">
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className={layout === 'Two columns' ? 'col-span-2 space-y-4' : 'space-y-4'}>
          {data.summary && (
            <div>
              <h3 className="font-extrabold uppercase tracking-widest text-[9px] mb-2" style={{ color }}>
                Summary
              </h3>
              <p className="text-slate-600 leading-relaxed text-[10px]">{data.summary}</p>
            </div>
          )}

          <div>
            <h3 className="font-extrabold uppercase tracking-widest text-[9px] mb-2" style={{ color }}>
              Experience
            </h3>
            <div className="space-y-4">
              {(data.experience || []).map((exp, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between items-start">
                    <div className="font-bold text-slate-800">{exp.role || 'Job Role'}</div>
                    <div className="text-slate-400 font-mono text-[9px] shrink-0 ml-2">
                      {exp.startDate}
                      {exp.endDate ? ` – ${exp.endDate}` : ''}
                    </div>
                  </div>
                  <div className="text-slate-500 font-semibold text-[10px]">{exp.company || 'Employer'}</div>
                  <p className="text-slate-600 leading-relaxed text-[9.5px] mt-0.5 whitespace-pre-line">{exp.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();

  const [, setUser] = useState(() => {
    const cached = localStorage.getItem('tonycv_user');
    return cached ? JSON.parse(cached) : null;
  });
  const [registerOpen, setRegisterOpen] = useState(false);

  useEffect(() => {
    const checkUser = () => {
      const cached = localStorage.getItem('tonycv_user');
      setUser(cached ? JSON.parse(cached) : null);
    };
    window.addEventListener('storage', checkUser);
    return () => window.removeEventListener('storage', checkUser);
  }, []);

  // Onboarding settings
  const [experience, setExperience] = useState(null);
  const [isStudent, setIsStudent] = useState(null);
  const [photoEnabled, setPhotoEnabled] = useState(false);
  const [layoutPref, setLayoutPref] = useState('Two columns');
  const [selectedColor, setSelectedColor] = useState(TEMPLATE_COLORS[0].value);

  // Resume form data
  const [resumeData, setResumeData] = useState({
    name: '', profession: '', email: '', phone: '', location: '',
    linkedin: '', website: '', summary: '', photoUrl: '',
    education: [{ school: '', degree: '', field: '', date: '' }],
    experience: [{ role: '', company: '', startDate: '', endDate: '', desc: '' }],
    skills: [],
  });
  const [skillInput, setSkillInput] = useState('');
  const [builderStep, setBuilderStep] = useState(0);

  // UI status
  const [isLoading, setIsLoading] = useState(false);
  const [analysisStage, setAnalysisStage] = useState(null);
  const [error, setError] = useState('');
  const [companies, setCompanies] = useState(FALLBACK_COMPANIES);
  const abortControllerRef = useRef(null);
  const photoRef = useRef(null);

  // FAQ & Interactive Console State
  const [openFaq, setOpenFaq] = useState(null);
  const [showWizard, setShowWizard] = useState(false);
  const [step, setStep] = useState('option_select');
  const [, setSelectedOption] = useState(null);

  useEffect(() => {
    api
      .get('/companies')
      .then((r) => setCompanies(r.data?.companies || FALLBACK_COMPANIES))
      .catch(() => {});
  }, []);

  const openInteractiveConsole = () => {
    setShowWizard(true);
    setTimeout(() => {
      const el = document.getElementById('interactive-wizard-section');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleAnalyze = async (formData) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setAnalysisStage('connecting');
    setError('');
    try {
      const data = await analyzeResume(formData, setAnalysisStage, controller.signal);
      navigate('/dashboard', { state: { analysisData: data } });
    } catch (err) {
      if (err.name !== 'AbortError' && err.name !== 'CanceledError') {
        setError(classifyError(err));
      }
    } finally {
      setIsLoading(false);
      setAnalysisStage(null);
    }
  };

  const handleScratchAnalyze = async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setAnalysisStage('connecting');
    setError('');
    try {
      const el = document.getElementById('live-resume-preview');
      const blob = await html2pdf()
        .set({
          margin: 0,
          filename: 'resume.pdf',
          image: { type: 'jpeg', quality: 0.98 },
          jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
        })
        .from(el)
        .outputPdf('blob');
      const file = new File([blob], 'resume.pdf', { type: 'application/pdf' });
      const fd = new FormData();
      fd.append('cv_file', file);
      fd.append('target_company', FALLBACK_COMPANIES[0] || 'Google');
      fd.append('job_description', '');
      const data = await analyzeResume(fd, setAnalysisStage, controller.signal);
      navigate('/dashboard', { state: { analysisData: data } });
    } catch (err) {
      if (err.name !== 'AbortError' && err.name !== 'CanceledError') {
        setError(classifyError(err));
      }
    } finally {
      setIsLoading(false);
      setAnalysisStage(null);
    }
  };

  const updateEdu = (i, field, val) =>
    setResumeData((p) => {
      const ed = [...p.education];
      ed[i] = { ...ed[i], [field]: val };
      return { ...p, education: ed };
    });
  const addEdu = () =>
    setResumeData((p) => ({
      ...p,
      education: [...p.education, { school: '', degree: '', field: '', date: '' }],
    }));
  const removeEdu = (i) =>
    setResumeData((p) => ({ ...p, education: p.education.filter((_, idx) => idx !== i) }));

  const updateExp = (i, field, val) =>
    setResumeData((p) => {
      const ex = [...p.experience];
      ex[i] = { ...ex[i], [field]: val };
      return { ...p, experience: ex };
    });
  const addExp = () =>
    setResumeData((p) => ({
      ...p,
      experience: [...p.experience, { role: '', company: '', startDate: '', endDate: '', desc: '' }],
    }));
  const removeExp = (i) =>
    setResumeData((p) => ({ ...p, experience: p.experience.filter((_, idx) => idx !== i) }));

  const addSkill = () => {
    const s = skillInput.trim();
    if (s && !resumeData.skills.includes(s)) {
      setResumeData((p) => ({ ...p, skills: [...p.skills, s] }));
      setSkillInput('');
    }
  };
  const removeSkill = (s) =>
    setResumeData((p) => ({ ...p, skills: p.skills.filter((x) => x !== s) }));

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setResumeData((p) => ({ ...p, photoUrl: URL.createObjectURL(file) }));
  };

  const BUILDER_STEPS = [
    { id: 'contact', label: 'Contact Info' },
    { id: 'summary', label: 'Summary' },
    { id: 'education', label: 'Education' },
    { id: 'experience', label: 'Experience' },
    { id: 'skills', label: 'Skills' },
    { id: 'preview', label: 'Preview & Analyse' },
  ];

  const inputCls =
    'w-full border border-[#101114]/12 rounded-xl px-4 py-2.5 text-sm text-[#101114] focus:outline-none focus:ring-2 focus:ring-[#3569F6]/25 focus:border-[#3569F6] bg-white transition';
  const labelCls = 'block text-xs font-semibold text-[#525560] mb-1 uppercase tracking-wide';

  const faqs = [
    {
      q: 'What is an AI resume check?',
      a: 'An AI resume check parses your uploaded PDF, extracts key skills and sections, checks ATS readability, and compares your profile against role requirements using NLP and semantic embeddings.',
    },
    {
      q: 'How do I know my resume has a good ATS score?',
      a: 'An ATS compatibility score above 75/100 indicates strong structural clarity and keyword alignment. TonyCV breaks down formatting, section completeness, and missing skills so you can refine weak areas directly.',
    },
    {
      q: 'How does TonyCV combine ML and semantic matching?',
      a: 'TonyCV pairs a scikit-learn classification pipeline with transformer-based semantic similarity and spaCy NLP extraction so related skills and domain experience are evaluated intelligently.',
    },
    {
      q: 'Which resume file format works best?',
      a: 'PDF is the recommended format because it preserves fonts, spacing, and layout consistency across applicant tracking systems and recruiter reviews.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FBF6EF] text-[#101114]">
      {/* 1. VELA-INSPIRED DYNAMIC ANIMATED HERO */}
      <AnimatedHero
        onAnalyzeClick={openInteractiveConsole}
        onExploreBuilder={() => navigate('/resume-builder')}
      />

      {/* 2. CURVED STATS / CAPABILITY SECTION */}
      <CurvedStatsSection />

      {/* 3. INTERACTIVE RESUME ANALYZER & BUILDER CONSOLE */}
      <section
        id="interactive-wizard-section"
        aria-label="Live Resume Analyzer Console"
        className="scroll-mt-20 px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20 bg-[#FBF6EF]"
      >
        <div className="max-w-7xl mx-auto">
          {!showWizard ? (
            <div className="rounded-[2rem] bg-white border border-[#101114]/10 p-8 sm:p-12 shadow-[0_18px_46px_rgba(16,17,20,0.05)] flex flex-col lg:flex-row items-center justify-between gap-8">
              <div className="space-y-3 max-w-2xl text-center lg:text-left">
                <span className="inline-block px-3 py-1 rounded-full bg-[#E7EDFF] text-[#3569F6] text-xs font-bold uppercase tracking-wider">
                  Live Workspace
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#101114]">
                  Ready to analyze your PDF or build a new resume?
                </h2>
                <p className="text-sm sm:text-[15px] text-[#525560] leading-relaxed">
                  Launch the interactive console below to upload your resume directly to our FastAPI ML engine, or step through our quick-start builder.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full lg:w-auto">
                <button
                  type="button"
                  onClick={openInteractiveConsole}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-sm font-semibold shadow-md transition-all cursor-pointer"
                >
                  <span>Launch Analyzer Console</span>
                  <FiArrowRight size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/analyze')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#F5F3EF] hover:bg-[#E7EDFF] text-[#101114] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>Full Upload Page</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[2rem] bg-white border border-[#101114]/10 p-6 sm:p-10 shadow-[0_24px_60px_rgba(16,17,20,0.08)]">
              <div className="flex justify-between items-center mb-8 border-b border-[#101114]/8 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3569F6]" aria-hidden="true" />
                  <span className="text-xs font-bold tracking-[0.14em] text-[#525560] uppercase">
                    TonyCV Live Console
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWizard(false)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#525560] hover:text-red-600 font-semibold px-3 py-1.5 rounded-full hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <FiX size={14} aria-hidden="true" /> Close Console
                </button>
              </div>

              <AnimatePresence mode="wait">
                {step === 'option_select' && (
                  <motion.div
                    key="option_select"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                  >
                    <div className="text-center mb-6">
                      <h2 className="font-display text-3xl font-extrabold text-[#101114] mb-2">
                        Select Your Path
                      </h2>
                      <p className="text-[#525560] text-sm max-w-md mx-auto">
                        Upload an existing PDF resume for instant AI scoring, or build a fresh resume step-by-step.
                      </p>
                    </div>

                    <ResumeGraderScanner />

                    <div className="grid md:grid-cols-2 gap-6 mt-6 max-w-3xl mx-auto">
                      {[
                        {
                          key: 'upload',
                          icon: <FiUploadCloud size={28} />,
                          title: 'Upload & Analyse',
                          desc: 'Upload your PDF resume and get an instant AI-powered ATS score, keyword analysis, and role-fit report.',
                          badge: 'Most Popular',
                          bg: '#E7EDFF',
                          accent: '#3569F6',
                        },
                        {
                          key: 'scratch',
                          icon: <FiEdit3 size={28} />,
                          title: 'Build from Scratch',
                          desc: 'Use our guided resume wizard to create a clean resume with live preview, then analyse it immediately.',
                          badge: 'Step-by-step',
                          bg: '#EDE5F5',
                          accent: '#6D28D9',
                        },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setSelectedOption(opt.key);
                            setStep(opt.key === 'upload' ? 'form_input' : 'wizard_experience');
                          }}
                          className="relative text-left p-7 rounded-3xl border border-[#101114]/10 bg-[#FBF6EF]/60 hover:bg-white hover:border-[#3569F6]/40 hover:shadow-lg transition-all group cursor-pointer"
                        >
                          <div
                            className="absolute top-5 right-5 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full"
                            style={{ backgroundColor: opt.bg, color: opt.accent }}
                          >
                            {opt.badge}
                          </div>
                          <div
                            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
                            style={{ backgroundColor: opt.bg, color: opt.accent }}
                          >
                            {opt.icon}
                          </div>
                          <h3 className="font-display text-xl font-bold text-[#101114] mb-2">{opt.title}</h3>
                          <p className="text-[#525560] text-sm leading-relaxed">{opt.desc}</p>
                          <div
                            className="mt-5 flex items-center gap-2 font-semibold text-sm"
                            style={{ color: opt.accent }}
                          >
                            Get started <FiArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}

                {step === 'wizard_experience' && (
                  <motion.div
                    key="wizard_experience"
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                  >
                    <WizardShell
                      title="How long have you been working?"
                      subtitle="This helps us tailor your resume structure to your career stage."
                      onBack={() => setStep('option_select')}
                    >
                      <div className="grid sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
                        {[
                          { label: 'No Experience', icon: <FiStar size={26} />, desc: 'Student or first-time jobseeker' },
                          { label: 'Less Than 3 Years', icon: <FiBriefcase size={26} />, desc: 'Early-career professional' },
                          { label: '3+ Years', icon: <FiAward size={26} />, desc: 'Experienced professional' },
                        ].map((opt) => (
                          <WizardCard
                            key={opt.label}
                            icon={opt.icon}
                            label={opt.label}
                            desc={opt.desc}
                            selected={experience === opt.label}
                            onClick={() => {
                              setExperience(opt.label);
                              setStep('wizard_student');
                            }}
                          />
                        ))}
                      </div>
                    </WizardShell>
                  </motion.div>
                )}

                {step === 'wizard_student' && (
                  <motion.div
                    key="wizard_student"
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                  >
                    <WizardShell
                      title="Are you a student?"
                      subtitle="Students receive layouts optimized for internships and entry-level roles."
                      onBack={() => setStep('wizard_experience')}
                    >
                      <div className="grid sm:grid-cols-2 gap-4 max-w-lg mx-auto">
                        {[
                          { label: "Yes, I'm a student", icon: <FiHeart size={26} />, val: true },
                          { label: "No, I'm not a student", icon: <FiUsers size={26} />, val: false },
                        ].map((opt) => (
                          <WizardCard
                            key={opt.label}
                            icon={opt.icon}
                            label={opt.label}
                            selected={isStudent === opt.val}
                            onClick={() => {
                              setIsStudent(opt.val);
                              setStep('wizard_photo');
                            }}
                          />
                        ))}
                      </div>
                    </WizardShell>
                  </motion.div>
                )}

                {step === 'wizard_photo' && (
                  <motion.div
                    key="wizard_photo"
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                  >
                    <WizardShell
                      title="Will you add a photo to your resume?"
                      subtitle="Choose based on your region and industry norms."
                      onBack={() => setStep('wizard_student')}
                    >
                      <div className="grid sm:grid-cols-2 gap-4 max-w-lg mx-auto">
                        {[
                          { label: 'With photo', icon: <FiCamera size={26} />, val: true, desc: 'Common in Europe, Asia, and creative roles' },
                          { label: 'Without photo', icon: <FiUser size={26} />, val: false, desc: 'Standard for US, UK, and tech applications' },
                        ].map((opt) => (
                          <WizardCard
                            key={opt.label}
                            icon={opt.icon}
                            label={opt.label}
                            desc={opt.desc}
                            selected={photoEnabled === opt.val}
                            onClick={() => {
                              setPhotoEnabled(opt.val);
                              setStep('wizard_layout');
                            }}
                          />
                        ))}
                      </div>
                    </WizardShell>
                  </motion.div>
                )}

                {step === 'wizard_layout' && (
                  <motion.div
                    key="wizard_layout"
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                  >
                    <WizardShell
                      title="What layout suits you best?"
                      subtitle="Two columns organize skills efficiently; one column gives more horizontal depth."
                      onBack={() => setStep('wizard_photo')}
                    >
                      <div className="grid sm:grid-cols-2 gap-4 max-w-lg mx-auto">
                        {[
                          { label: 'Two columns', icon: '▐▌', desc: 'Compact and well-organised' },
                          { label: 'One column', icon: '▐', desc: 'Traditional, ideal for detailed history' },
                        ].map((opt) => (
                          <WizardCard
                            key={opt.label}
                            icon={<span className="text-3xl">{opt.icon}</span>}
                            label={opt.label}
                            desc={opt.desc}
                            selected={layoutPref === opt.label}
                            onClick={() => {
                              setLayoutPref(opt.label);
                              setStep('wizard_color');
                            }}
                          />
                        ))}
                      </div>
                    </WizardShell>
                  </motion.div>
                )}

                {step === 'wizard_color' && (
                  <motion.div
                    key="wizard_color"
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                  >
                    <WizardShell
                      title="Pick your accent color"
                      subtitle="Customize the visual tone of your resume."
                      onBack={() => setStep('wizard_layout')}
                    >
                      <div className="flex flex-wrap justify-center gap-4 max-w-lg mx-auto">
                        {TEMPLATE_COLORS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setSelectedColor(c.value)}
                            className="flex flex-col items-center gap-2 group cursor-pointer"
                          >
                            <div
                              className="w-14 h-14 rounded-2xl shadow-md transition-transform group-hover:scale-105"
                              style={{
                                backgroundColor: c.value,
                                outline: selectedColor === c.value ? `3px solid ${c.value}` : '3px solid transparent',
                                outlineOffset: 3,
                              }}
                            />
                            <span className="text-xs font-semibold text-[#525560]">{c.name}</span>
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-center mt-8">
                        <button
                          type="button"
                          onClick={() => setStep('builder')}
                          className="inline-flex items-center gap-2 px-8 py-3.5 rounded-full text-white font-semibold text-sm shadow-lg transition-transform hover:-translate-y-0.5 cursor-pointer"
                          style={{ backgroundColor: selectedColor }}
                        >
                          Continue to Builder <FiArrowRight size={16} />
                        </button>
                      </div>
                    </WizardShell>
                  </motion.div>
                )}

                {step === 'builder' && (
                  <motion.div
                    key="builder"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                  >
                    <div className="flex flex-wrap items-center gap-2 mb-8">
                      <button
                        type="button"
                        onClick={() => setStep('wizard_color')}
                        className="flex items-center gap-1.5 text-[#525560] hover:text-[#101114] font-medium text-sm cursor-pointer"
                      >
                        <FiArrowLeft size={16} /> Back
                      </button>
                      <div className="flex-1 h-px bg-[#101114]/10 hidden sm:block" />
                      {BUILDER_STEPS.map((s, i) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setBuilderStep(i)}
                          className={`text-xs font-semibold px-3.5 py-1.5 rounded-full transition cursor-pointer ${
                            builderStep === i ? 'text-white' : 'text-[#525560] hover:bg-[#F5F3EF]'
                          }`}
                          style={builderStep === i ? { backgroundColor: selectedColor } : {}}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid lg:grid-cols-2 gap-8">
                      <div className="bg-[#FBF6EF]/60 rounded-3xl border border-[#101114]/8 p-6 sm:p-8 space-y-6">
                        <h3 className="font-display text-xl font-bold text-[#101114]">
                          {BUILDER_STEPS[builderStep].label}
                        </h3>

                        {builderStep === 0 && (
                          <div className="space-y-4">
                            {photoEnabled && (
                              <div className="flex items-center gap-4">
                                <div
                                  className="w-16 h-16 rounded-full bg-white border-2 border-dashed border-[#101114]/20 flex items-center justify-center overflow-hidden cursor-pointer"
                                  onClick={() => photoRef.current?.click()}
                                >
                                  {resumeData.photoUrl ? (
                                    <img src={resumeData.photoUrl} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <FiCamera size={22} className="text-[#787B87]" />
                                  )}
                                </div>
                                <div>
                                  <p className="text-sm font-semibold text-[#101114]">Profile Photo</p>
                                  <button
                                    type="button"
                                    onClick={() => photoRef.current?.click()}
                                    className="text-xs text-[#3569F6] hover:underline"
                                  >
                                    Upload photo
                                  </button>
                                </div>
                                <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                              </div>
                            )}
                            {[
                              { f: 'name', label: 'Full Name', ph: 'John Smith' },
                              { f: 'profession', label: 'Job Title', ph: 'Software Engineer' },
                              { f: 'email', label: 'Email', ph: 'john@email.com' },
                              { f: 'phone', label: 'Phone', ph: '+91 98765 43210' },
                              { f: 'location', label: 'Location', ph: 'Mumbai, India' },
                              { f: 'linkedin', label: 'LinkedIn URL', ph: 'linkedin.com/in/johnsmith' },
                              { f: 'website', label: 'Website / GitHub', ph: 'github.com/johnsmith' },
                            ].map(({ f, label, ph }) => (
                              <div key={f}>
                                <label className={labelCls}>{label}</label>
                                <input
                                  className={inputCls}
                                  placeholder={ph}
                                  value={resumeData[f]}
                                  onChange={(e) => setResumeData((p) => ({ ...p, [f]: e.target.value }))}
                                />
                              </div>
                            ))}
                          </div>
                        )}

                        {builderStep === 1 && (
                          <div>
                            <label className={labelCls}>Professional Summary</label>
                            <textarea
                              className={`${inputCls} resize-none`}
                              rows={7}
                              placeholder="A results-driven software engineer building scalable web applications…"
                              value={resumeData.summary}
                              onChange={(e) => setResumeData((p) => ({ ...p, summary: e.target.value }))}
                            />
                          </div>
                        )}

                        {builderStep === 2 && (
                          <div className="space-y-5">
                            {resumeData.education.map((edu, i) => (
                              <div key={i} className="relative border border-[#101114]/8 rounded-2xl p-4 space-y-3 bg-white">
                                {resumeData.education.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeEdu(i)}
                                    className="absolute top-3 right-3 text-[#787B87] hover:text-red-500"
                                  >
                                    <FiTrash2 size={14} />
                                  </button>
                                )}
                                {[
                                  { f: 'school', label: 'School / University', ph: 'IIT Bombay' },
                                  { f: 'degree', label: 'Degree', ph: 'Bachelor of Technology' },
                                  { f: 'field', label: 'Field of Study', ph: 'Computer Science' },
                                  { f: 'date', label: 'Graduation Year', ph: '2022' },
                                ].map(({ f, label, ph }) => (
                                  <div key={f}>
                                    <label className={labelCls}>{label}</label>
                                    <input
                                      className={inputCls}
                                      placeholder={ph}
                                      value={edu[f]}
                                      onChange={(e) => updateEdu(i, f, e.target.value)}
                                    />
                                  </div>
                                ))}
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={addEdu}
                              className="flex items-center gap-2 text-[#3569F6] text-sm font-semibold hover:underline"
                            >
                              <FiPlus size={14} /> Add Education
                            </button>
                          </div>
                        )}

                        {builderStep === 3 && (
                          <div className="space-y-5">
                            {resumeData.experience.map((exp, i) => (
                              <div key={i} className="relative border border-[#101114]/8 rounded-2xl p-4 space-y-3 bg-white">
                                {resumeData.experience.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeExp(i)}
                                    className="absolute top-3 right-3 text-[#787B87] hover:text-red-500"
                                  >
                                    <FiTrash2 size={14} />
                                  </button>
                                )}
                                {[
                                  { f: 'role', label: 'Job Title', ph: 'Senior Software Engineer' },
                                  { f: 'company', label: 'Company', ph: 'Google' },
                                  { f: 'startDate', label: 'Start Date', ph: 'Jan 2022' },
                                  { f: 'endDate', label: 'End Date', ph: 'Present' },
                                ].map(({ f, label, ph }) => (
                                  <div key={f}>
                                    <label className={labelCls}>{label}</label>
                                    <input
                                      className={inputCls}
                                      placeholder={ph}
                                      value={exp[f]}
                                      onChange={(e) => updateExp(i, f, e.target.value)}
                                    />
                                  </div>
                                ))}
                                <div>
                                  <label className={labelCls}>Description / Achievements</label>
                                  <textarea
                                    className={`${inputCls} resize-none`}
                                    rows={4}
                                    placeholder="• Led a team of 5 engineers…&#10;• Reduced API latency by 35%…"
                                    value={exp.desc}
                                    onChange={(e) => updateExp(i, 'desc', e.target.value)}
                                  />
                                </div>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={addExp}
                              className="flex items-center gap-2 text-[#3569F6] text-sm font-semibold hover:underline"
                            >
                              <FiPlus size={14} /> Add Experience
                            </button>
                          </div>
                        )}

                        {builderStep === 4 && (
                          <div className="space-y-4">
                            <div className="flex gap-2">
                              <input
                                className={inputCls}
                                placeholder="e.g. React, Python, SQL…"
                                value={skillInput}
                                onChange={(e) => setSkillInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && addSkill()}
                              />
                              <button
                                type="button"
                                onClick={addSkill}
                                className="px-5 py-2.5 rounded-xl text-white font-semibold text-sm shrink-0"
                                style={{ backgroundColor: selectedColor }}
                              >
                                Add
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {resumeData.skills.map((s) => (
                                <span
                                  key={s}
                                  className="flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold text-white"
                                  style={{ backgroundColor: selectedColor }}
                                >
                                  {s}
                                  <button type="button" onClick={() => removeSkill(s)} className="hover:opacity-75">
                                    <FiX size={12} />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {builderStep === 5 && (
                          <div className="space-y-4">
                            <p className="text-[#525560] text-sm">
                              Your resume is ready. Review the live preview, then click Analyse to generate your full AI report.
                            </p>
                            {error && (
                              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200">
                                <p className="text-red-700 text-sm">{error}</p>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={handleScratchAnalyze}
                              disabled={isLoading}
                              className="w-full py-4 rounded-full text-white font-semibold text-sm shadow-lg disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                              style={{ backgroundColor: selectedColor }}
                            >
                              {isLoading ? (
                                <>
                                  <span className="animate-spin inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full" />{' '}
                                  Analysing…
                                </>
                              ) : (
                                <>
                                  <FiCheck size={16} /> Analyse My Resume
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        <div className="flex justify-between pt-4">
                          {builderStep > 0 && (
                            <button
                              type="button"
                              onClick={() => setBuilderStep((s) => s - 1)}
                              className="flex items-center gap-1.5 text-[#525560] hover:text-[#101114] font-medium text-sm"
                            >
                              <FiArrowLeft size={14} /> Previous
                            </button>
                          )}
                          {builderStep < BUILDER_STEPS.length - 1 && (
                            <button
                              type="button"
                              onClick={() => setBuilderStep((s) => s + 1)}
                              className="ml-auto flex items-center gap-1.5 font-semibold text-sm px-5 py-2.5 rounded-full text-white"
                              style={{ backgroundColor: selectedColor }}
                            >
                              Next <FiArrowRight size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="hidden lg:block">
                        <div className="sticky top-24">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold text-[#787B87] uppercase tracking-wider">
                              Live Preview
                            </span>
                            <div className="flex gap-2">
                              {TEMPLATE_COLORS.map((c) => (
                                <button
                                  key={c.value}
                                  type="button"
                                  onClick={() => setSelectedColor(c.value)}
                                  aria-label={`Select ${c.name} color`}
                                  className="w-5 h-5 rounded-full border-2 transition-transform hover:scale-110"
                                  style={{
                                    backgroundColor: c.value,
                                    borderColor: selectedColor === c.value ? c.value : 'transparent',
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                          <div
                            className="overflow-hidden rounded-2xl shadow-xl"
                            style={{ transform: 'scale(0.78)', transformOrigin: 'top center', marginBottom: '-22%' }}
                          >
                            <LiveResumePreview
                              data={resumeData}
                              color={selectedColor}
                              layout={layoutPref}
                              photoEnabled={photoEnabled}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 'form_input' && (
                  <motion.div
                    key="form_input"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                  >
                    <div className="text-center mb-8">
                      <button
                        type="button"
                        onClick={() => setStep('option_select')}
                        className="flex items-center gap-2 text-[#525560] hover:text-[#101114] mb-4 font-medium mx-auto cursor-pointer"
                      >
                        <FiArrowLeft size={16} /> Back
                      </button>
                      <h3 className="font-display text-3xl font-extrabold text-[#101114] mb-2">
                        Upload &amp; Analyse
                      </h3>
                      <p className="text-[#525560] text-sm">
                        Upload your resume PDF and provide the target company &amp; job description.
                      </p>
                    </div>

                    {error && (
                      <div className="mb-6 flex items-center gap-3 px-5 py-4 rounded-2xl bg-red-50 border border-red-200">
                        <p className="text-red-700 text-sm font-medium">{error}</p>
                      </div>
                    )}

                    <InputForm
                      onAnalyze={handleAnalyze}
                      isLoading={isLoading}
                      companies={companies}
                      analysisStage={analysisStage}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>

      {/* 4. PLATFORM OVERVIEW & HOW IT WORKS */}
      <FeatureShowcase />

      {/* 5. AI RESUME ANALYSIS SHOWCASE & CV BUILDER SHOWCASE */}
      <ResumePreview onLaunchAnalyzer={openInteractiveConsole} />

      {/* 6. CAREER INTELLIGENCE & FINAL CTA */}
      <CareerSection onStartNow={() => navigate('/analyze')} />

      {/* 7. FREQUENTLY ASKED QUESTIONS */}
      <section aria-label="Frequently Asked Questions" className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#F5F3EF] border-t border-[#101114]/8">
        <div className="max-w-3xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#3569F6]">
              FAQ
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#101114]">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="space-y-3.5">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="bg-white border border-[#101114]/8 rounded-2xl overflow-hidden shadow-xs"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-5 sm:p-6 text-left flex justify-between items-center gap-4 text-[#101114] hover:bg-[#FBF6EF]/60 transition-colors font-semibold text-sm sm:text-[15px] cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <FiChevronUp size={18} className="text-[#3569F6] shrink-0" aria-hidden="true" />
                    ) : (
                      <FiChevronDown size={18} className="text-[#787B87] shrink-0" aria-hidden="true" />
                    )}
                  </button>
                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="border-t border-[#101114]/8 px-5 sm:px-6 py-4 text-sm text-[#525560] leading-relaxed bg-[#FBF6EF]/40"
                      >
                        {faq.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <RegisterPopup
        isOpen={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onAuthSuccess={(u) => setUser(u)}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────
   SHARED WIZARD COMPONENTS
───────────────────────────────────────────── */
function WizardShell({ title, subtitle, onBack, children }) {
  return (
    <div className="max-w-3xl mx-auto">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-[#525560] hover:text-[#101114] font-medium text-sm mb-8 cursor-pointer"
      >
        <FiArrowLeft size={16} /> Back
      </button>
      <div className="text-center mb-10">
        <h3 className="font-display text-3xl font-extrabold text-[#101114] mb-3">{title}</h3>
        {subtitle && <p className="text-[#525560] text-base">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function WizardCard({ icon, label, desc, selected, onClick }) {
  return (
    <motion.button
      type="button"
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`relative flex flex-col items-center text-center gap-3 p-6 rounded-3xl border bg-white transition-all cursor-pointer ${
        selected
          ? 'border-[#3569F6] shadow-[0_12px_30px_rgba(53,105,246,0.14)] ring-1 ring-[#3569F6]'
          : 'border-[#101114]/10 hover:border-[#3569F6]/40'
      }`}
    >
      {selected && (
        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[#3569F6] flex items-center justify-center">
          <FiCheck size={10} className="text-white" />
        </div>
      )}
      <div className={`transition ${selected ? 'text-[#3569F6]' : 'text-[#787B87]'}`}>{icon}</div>
      <span className="font-bold text-[#101114] text-sm">{label}</span>
      {desc && <span className="text-[#525560] text-xs leading-snug">{desc}</span>}
    </motion.button>
  );
}
