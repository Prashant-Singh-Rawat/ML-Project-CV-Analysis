import React, { useState, useRef, useEffect } from 'react';
import { FiUploadCloud, FiBriefcase, FiAward, FiArrowRight, FiUser, FiUsers, FiStar } from 'react-icons/fi';
import api from '../services/api';
import CompanySearchCombobox from './common/CompanySearchCombobox';

/**
 * Stage-driven loading configuration.
 * Each stage corresponds to a real backend processing step.
 * Progress bar fills proportionally based on stage index — not fake time estimates.
 */
const ANALYSIS_STAGES = {
  connecting: {
    icon: '⏳',
    text: 'Connecting to TonyCV AI Engine',
    sub: 'Establishing connection to the AI backend…',
    progress: 5,
  },
  waking: {
    icon: '⏳',
    text: 'Waking up AI backend',
    sub: 'The server is starting up — this takes 30–90s on free hosting. Please don\'t close this tab.',
    progress: 20,
  },
  ready: {
    icon: '✓',
    text: 'AI backend ready',
    sub: 'Starting resume analysis…',
    progress: 35,
    accent: '#10b981',
  },
  parsing: {
    icon: '📄',
    text: 'Processing your resume',
    sub: 'Extracting text, structure and entities from your PDF…',
    progress: 55,
  },
  analyzing: {
    icon: '🧠',
    text: 'AI analysis in progress',
    sub: 'Evaluating skills, experience, education and ATS compatibility…',
    progress: 75,
  },
  finishing: {
    icon: '📊',
    text: 'Generating insights',
    sub: 'Preparing your personalised recommendations and hiring score…',
    progress: 90,
  },
  complete: {
    icon: '✓',
    text: 'Analysis complete!',
    sub: 'Your CV analysis is ready. Loading results…',
    progress: 100,
    accent: '#10b981',
  },
  timeout: {
    icon: '⚠️',
    text: 'Server taking longer than expected',
    sub: 'The AI backend is under high load. Your CV is ready — you can retry.',
    progress: 0,
    accent: '#f59e0b',
  },
};

const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const isSupportedCvFile = (file) => {
  if (!file) return false;
  const name = (file.name || '').toLowerCase();
  return (
    name.endsWith('.pdf') ||
    name.endsWith('.docx') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.webp') ||
    ACCEPTED_MIME_TYPES.has(file.type)
  );
};

const InputForm = ({ onAnalyze, isLoading, analysisStage }) => {
  const [cvFile, setCvFile]             = useState(null);
  const [cgpa, setCgpa]                 = useState('');
  const [targetCompany, setTargetCompany] = useState('');
  const [targetRole, setTargetRole]     = useState('');
  const [suggestedRoles, setSuggestedRoles] = useState([]);
  const [customJd, setCustomJd]         = useState('');
  const [showJdInput, setShowJdInput]   = useState(false);
  const [githubUrl, setGithubUrl]       = useState('');
  const [experienceLevel, setExperienceLevel] = useState('fresher');
  const [dragOver, setDragOver] = useState(false);
  const [fileError, setFileError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const elapsedRef                      = useRef(null);
  // Track whether we've already started (to show retry hint)
  const [hasAttempted, setHasAttempted] = useState(false);

  // Voice Input State
  const [isListening, setIsListening]   = useState(false);
  const [voiceText, setVoiceText]       = useState('');
  const [, setDetectedSkills] = useState([]);
  const recognitionRef                  = useRef(null);

  const KNOWN_SKILLS = [
    'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'Swift', 'Kotlin', 'TypeScript', 'JavaScript',
    'React', 'Angular', 'Vue', 'Node.js', 'Express', 'Django', 'Flask', 'Spring Boot',
    'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis',
    'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform',
    'Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision', 'TensorFlow', 'PyTorch',
    'Data Analysis', 'Pandas', 'NumPy', 'Git', 'GitHub', 'HTML', 'CSS',
  ];

  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        const fullText = (voiceText + ' ' + finalTranscript).trim();
        if (finalTranscript) {
          setVoiceText(fullText);
          const text = fullText.toLowerCase();
          const found = KNOWN_SKILLS.filter(skill => text.includes(skill.toLowerCase()));
          setDetectedSkills([...new Set(found)]);
        }
      };

      recognition.onerror = () => setIsListening(false);
      recognition.onend   = () => setIsListening(false);
      recognitionRef.current = recognition;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Elapsed timer — for secondary display only (not for progress bar)
  useEffect(() => {
    if (isLoading) {
      setElapsed(0);
      setHasAttempted(true);
      elapsedRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
    } else {
      clearInterval(elapsedRef.current);
    }
    return () => clearInterval(elapsedRef.current);
  }, [isLoading]);

  useEffect(() => {
    const comp = (targetCompany || '').trim();
    if (!comp) {
      setSuggestedRoles([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/features/positions', { params: { company: comp }, timeout: 8000 });
        const titles = (res.data?.positions || []).map((p) => p.title).filter(Boolean);
        setSuggestedRoles(Array.from(new Set(titles)));
      } catch {
        setSuggestedRoles([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [targetCompany]);

  // Resolve the current stage config from the analysisStage prop
  const activeStage = ANALYSIS_STAGES[analysisStage] || ANALYSIS_STAGES.connecting;

  const _toggleVoice = () => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setVoiceText('');
      setDetectedSkills([]);
      recognitionRef.current.start();
      setIsListening(true);
    }
  };

  const _removeSkill = (skill) => setDetectedSkills(prev => prev.filter(s => s !== skill));

  const validateAndSetFile = (file) => {
    if (!file) return;
    if (!isSupportedCvFile(file)) {
      setFileError('Please upload a PDF, DOCX, or PNG/JPG/WEBP resume image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFileError('File is too large. Please upload a file under 10 MB.');
      return;
    }
    setFileError('');
    setCvFile(file);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!cvFile) {
      setFileError('Please upload your Resume/CV (PDF, DOCX, or Image).');
      return;
    }
    if (!isSupportedCvFile(cvFile)) {
      setFileError('Please upload a PDF, DOCX, or PNG/JPG/WEBP resume image.');
      return;
    }
    if (cvFile.size > 10 * 1024 * 1024) {
      setFileError('File is too large. Please upload a file under 10 MB.');
      return;
    }
    setFileError('');
    const fd = new FormData();
    fd.append('cv_file', cvFile);
    if (cgpa) fd.append('cgpa', parseFloat(cgpa));
    if (targetCompany) fd.append('target_company', targetCompany);
    if (targetRole) fd.append('target_role', targetRole);
    if (customJd.trim()) fd.append('job_description', customJd.trim());
    if (githubUrl) fd.append('github_url', githubUrl);
    fd.append('experience_level', experienceLevel);

    onAnalyze(fd);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    validateAndSetFile(file);
  };

  const _supportsVoice = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;

  const inputCls = "w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40 bg-white transition";

  return (
    <div className="bg-white rounded-3xl border border-slate-100 p-8 shadow-xl max-w-2xl mx-auto text-left">
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
          <FiUploadCloud size={22} />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-800">Optimize Your CV</h2>
          <p className="text-slate-400 text-xs mt-0.5">Upload PDF, DOCX, or a Resume Photo — scored against live company job descriptions.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* File Upload Zone */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wide">Resume / CV (PDF, DOCX, or Image)</label>
          <div
            className={`border-2 border-dashed rounded-3xl p-8 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all ${
              dragOver
                ? 'border-[#3569F6] bg-[#E7EDFF]/40 scale-[1.01]'
                : cvFile
                ? 'border-[#3569F6] bg-[#E7EDFF]/20'
                : 'border-slate-200 hover:border-[#3569F6] bg-slate-50/50'
            }`}
            onClick={() => document.getElementById('cv-upload').click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <input
              id="cv-upload"
              type="file"
              accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => validateAndSetFile(e.target.files[0])}
            />
            <div className={`p-4 rounded-2xl transition-all ${cvFile ? 'bg-[#3569F6] text-white' : 'bg-slate-100 text-slate-500'}`}>
              <FiUploadCloud size={28} />
            </div>
            <div className="text-center">
              <p className="text-slate-800 font-bold text-sm">
                {cvFile ? cvFile.name : 'Click to upload or drag & drop'}
              </p>
              <p className="text-slate-500 text-xs mt-1">
                {cvFile ? `${(cvFile.size / 1024 / 1024).toFixed(2)} MB • Ready for AI analysis` : 'PDF, DOCX, PNG, JPG, or WEBP • Max 10MB'}
              </p>
            </div>
            {cvFile && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setCvFile(null); setFileError(''); }}
                className="text-xs text-red-600 hover:underline mt-1 font-bold"
              >
                Remove File
              </button>
            )}
          </div>
          {fileError && (
            <p role="alert" className="mt-2 text-xs font-semibold text-red-600">
              {fileError}
            </p>
          )}
        </div>

        {/* CGPA & Company Fields (Optional) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wide">
              <FiAward size={14} /> CGPA <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="number"
              step="0.01"
              max="10"
              min="0"
              className={inputCls}
              placeholder="e.g. 8.5"
              value={cgpa}
              onChange={(e) => setCgpa(e.target.value)}
            />
          </div>

          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wide">
              <FiBriefcase size={14} /> Target Company <span className="text-slate-400 font-normal">(Type any company worldwide)</span>
            </label>
            <CompanySearchCombobox
              value={targetCompany}
              onChange={setTargetCompany}
              placeholder="Search or type any company (Stripe, Razorpay, Zomato...)"
            />
          </div>
        </div>

        {/* Target Role & Optional Live/Custom JD */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Target Position / Post <span className="text-slate-400 font-normal">(type any role or pick discovered positions)</span>
            </label>
            <button
              type="button"
              onClick={() => setShowJdInput((v) => !v)}
              className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              {showJdInput ? 'Hide custom JD' : '+ Paste specific JD (Optional)'}
            </button>
          </div>
          <input
            type="text"
            list="analyze-live-roles"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g. Frontend Engineer, SDE Intern, ML Engineer, Data Analyst..."
            className={inputCls}
          />
          {suggestedRoles.length > 0 && (
            <datalist id="analyze-live-roles">
              {suggestedRoles.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          )}
          {showJdInput && (
            <textarea
              rows={3}
              value={customJd}
              onChange={(e) => setCustomJd(e.target.value)}
              placeholder="Paste a specific Job Description here — otherwise TonyCV automatically fetches live Greenhouse/Lever postings for your selected company & role."
              className={`${inputCls} resize-none`}
            />
          )}
        </div>

        {/* Experience Level */}
        <div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wide">
            <FiUsers size={14} /> Experience Level
          </label>
          <div className="grid grid-cols-3 gap-2 border border-slate-200 p-1.5 rounded-2xl bg-white">
            {[
              { id: 'fresher', label: 'Fresher', icon: <FiUser size={16} />, sub: '0-1 years', color: '#10b981' },
              { id: 'experienced', label: 'Experienced', icon: <FiUsers size={16} />, sub: '2-5 years', color: '#f59e0b' },
              { id: 'highly_experienced', label: 'Highly Exp.', icon: <FiStar size={16} />, sub: '5+ years', color: '#8b5cf6' },
            ].map(exp => (
              <button
                key={exp.id}
                type="button"
                onClick={() => setExperienceLevel(exp.id)}
                className={`relative flex flex-col items-center gap-1.5 px-3 py-3 rounded-xl transition-all ${experienceLevel === exp.id ? 'text-slate-800' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-50'}`}
                style={experienceLevel === exp.id ? {
                  background: `linear-gradient(135deg, ${exp.color}15, ${exp.color}05)`,
                  border: `1px solid ${exp.color}40`,
                } : { border: '1px solid transparent' }}
              >
                <div style={{ color: experienceLevel === exp.id ? exp.color : 'inherit' }}>
                  {exp.icon}
                </div>
                <span className="text-xs font-bold">{exp.label}</span>
                <span className="text-[9px] text-slate-400 font-medium">{exp.sub}</span>
                {experienceLevel === exp.id && (
                  <div className="absolute top-2 right-2 w-2 h-2 rounded-full" style={{ background: exp.color }} />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* GitHub Link (Optional) */}
        <div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wide">
            <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="14" width="14" xmlns="http://www.w3.org/2000/svg">
              <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path>
            </svg>
            GitHub Profile URL <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <input
            type="url"
            className={inputCls}
            placeholder="e.g. https://github.com/username"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
          />
        </div>

        {/* Submit Button + Loading Progress */}
        {isLoading ? (
          <div
            className="w-full rounded-2xl overflow-hidden border bg-gradient-to-br from-blue-50 to-indigo-50 p-4"
            style={{ borderColor: activeStage.accent ? `${activeStage.accent}40` : '#bfdbfe' }}
          >
            {/* Real stage-based progress bar — NOT fake time percentage */}
            <div className="h-1.5 bg-blue-100 rounded-full mb-3 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${activeStage.progress}%`,
                  background: activeStage.accent
                    ? `linear-gradient(90deg, ${activeStage.accent}, ${activeStage.accent}cc)`
                    : 'linear-gradient(90deg, #3b82f6, #6366f1)',
                }}
              />
            </div>
            {/* Stage status */}
            <div className="flex items-center gap-3">
              {/* Spinner — hidden on complete/timeout stages */}
              {analysisStage !== 'complete' && analysisStage !== 'timeout' ? (
                <div
                  className="w-5 h-5 border-2 rounded-full animate-spin shrink-0"
                  style={{
                    borderColor: activeStage.accent ? `${activeStage.accent}40` : '#bfdbfe',
                    borderTopColor: activeStage.accent || '#2563eb',
                  }}
                />
              ) : (
                <span className="text-lg shrink-0">{activeStage.icon}</span>
              )}
              <div className="flex-1 min-w-0">
                <p
                  className="text-sm font-bold truncate"
                  style={{ color: activeStage.accent || '#1e40af' }}
                >
                  {activeStage.text}
                </p>
                <p className="text-xs text-blue-500 mt-0.5 leading-snug">{activeStage.sub}</p>
              </div>
              <span className="ml-auto text-xs font-mono text-blue-400 shrink-0">{elapsed}s</span>
            </div>
            {/* Waking stage hint — shown only when backend is actually sleeping */}
            {analysisStage === 'waking' && elapsed >= 20 && (
              <p className="mt-2 text-xs text-amber-600 font-semibold text-center">
                ⚡ Render free tier servers sleep after 15 min of inactivity. Hang tight!
              </p>
            )}
          </div>
        ) : (
          <button
            type="submit"
            disabled={!cvFile}
            className="w-full py-4 rounded-2xl text-white font-extrabold text-base shadow-lg disabled:opacity-60 flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
            style={{ background: 'linear-gradient(135deg, #1e3a8a, #3b82f6)' }}
          >
            {hasAttempted ? 'Retry Analysis' : 'Upload & Grade CV'} <FiArrowRight />
          </button>
        )}
      </form>
    </div>
  );
};

export default InputForm;
