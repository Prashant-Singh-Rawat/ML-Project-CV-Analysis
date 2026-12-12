import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import html2pdf from 'html2pdf.js';
import {
  FiArrowRight,
  FiEdit3,
  FiCheck,
  FiMessageSquare,
  FiDownload,
  FiCopy,
  FiZap,
} from 'react-icons/fi';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';

const LETTER_TYPES = [
  { title: 'Application Letter', desc: 'Introduce yourself and explain why you want the role.' },
  { title: 'Referral Letter', desc: 'When someone at the company referred you for the position.' },
  { title: 'Cold Cover Letter', desc: "Reach out to a company that hasn't advertised a role." },
  { title: 'Career Change Letter', desc: 'Explain your pivot and transferable skills clearly.' },
];

const TIPS = [
  { num: '01', title: 'Address the Hiring Manager', tip: 'Always find and use the hiring manager\'s name when available instead of generic salutations.' },
  { num: '02', title: 'Open with Impact', tip: 'Start with a compelling value statement that immediately links your background to the team\'s goals.' },
  { num: '03', title: 'Match the Job Description', tip: 'Mirror the core skills and terminology from the job posting so ATS scanners and reviewers align quickly.' },
  { num: '04', title: 'Show, Don\'t Tell', tip: 'Support claims with measurable results and concrete technical or project outcomes.' },
  { num: '05', title: 'Keep It Concise', tip: 'Aim for 3–4 focused paragraphs that fit cleanly on one page.' },
  { num: '06', title: 'Close with Intent', tip: 'End with a confident, polite call to action inviting an interview conversation.' },
];

const TEMPLATE_SAMPLE = `Dear Hiring Manager,

I am excited to apply for the [Job Title] position at [Company Name]. With hands-on experience in [Core Skills], I have built and delivered production solutions that align closely with your team's priorities.

In my recent work, I led [Key Project or Achievement], driving measurable improvements in performance and reliability. This experience strengthened my ability to collaborate across teams and ship thoughtful software quickly.

I am particularly drawn to [Company Name] because of your commitment to engineering excellence and user impact. I would welcome the opportunity to discuss how my background can contribute to your upcoming roadmap.

Thank you for your time and consideration.

Warm regards,
[Your Name]`;

export default function CoverLetterPage() {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  // Interactive Cover Letter Generator state
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [candidateName, setCandidateName] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tonycv_user') || 'null')?.name || '';
    } catch {
      return '';
    }
  });
  const [letterType, setLetterType] = useState('Application Letter');
  const [resumeHighlights, setResumeHighlights] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [generatedLetter, setGeneratedLetter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedGen, setCopiedGen] = useState(false);

  const handleCopySample = () => {
    navigator.clipboard.writeText(TEMPLATE_SAMPLE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!jobTitle.trim() || !companyName.trim() || !resumeHighlights.trim()) {
      setError('Please enter Job Title, Company Name, and your Resume Highlights.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      let polishedBody = resumeHighlights.trim();
      let matchedKeywords = [];

      const isReady = await ensureBackendReady();
      if (isReady) {
        const [rewriteRes, matchRes] = await Promise.allSettled([
          api.post('/features/rewrite', {
            section: 'summary',
            content: resumeHighlights.trim(),
          }),
          jobDescription.trim()
            ? api.post('/features/jd-match', {
                cv_text: resumeHighlights.trim(),
                job_description: jobDescription.trim(),
                candidate_skills: [],
              })
            : Promise.resolve(null),
        ]);

        if (rewriteRes.status === 'fulfilled' && rewriteRes.value?.data?.suggestions?.length) {
          polishedBody = rewriteRes.value.data.suggestions[0];
        }
        if (matchRes.status === 'fulfilled' && matchRes.value?.data?.matching_skills?.length) {
          matchedKeywords = matchRes.value.data.matching_skills.slice(0, 5);
        }
      }

      const roleLine = `${jobTitle.trim()} position at ${companyName.trim()}`;
      const openingByType = {
        'Application Letter': `I am writing to express my strong interest in the ${roleLine}.`,
        'Referral Letter': `Following a recommendation from a colleague familiar with your engineering culture, I am excited to apply for the ${roleLine}.`,
        'Cold Cover Letter': `I am reaching out to share my interest in contributing to ${companyName.trim()} in a ${jobTitle.trim()} capacity.`,
        'Career Change Letter': `With a proven foundation of transferable problem-solving and execution skills, I am eager to transition into the ${roleLine}.`,
      };

      const keywordSentence = matchedKeywords.length
        ? ` My background directly aligns with key competencies highlighted for this role, including ${matchedKeywords.join(', ')}.`
        : '';

      const jdSentence = jobDescription.trim()
        ? ` Reviewing your role requirements reinforced how strongly my experience matches what ${companyName.trim()} is building.`
        : '';

      const assembled = `Dear Hiring Manager,

${openingByType[letterType] || openingByType['Application Letter']}${keywordSentence}

${polishedBody}${jdSentence}

I would welcome the opportunity to discuss how my skills and track record can bring immediate value to ${companyName.trim()}. Thank you for your time and consideration.

Sincerely,
${candidateName.trim() || '[Your Name]'}`;

      setGeneratedLetter(assembled);
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCopyGenerated = () => {
    if (!generatedLetter) return;
    navigator.clipboard.writeText(generatedLetter);
    setCopiedGen(true);
    setTimeout(() => setCopiedGen(false), 2000);
  };

  const handleDownloadTxt = () => {
    if (!generatedLetter) return;
    const blob = new Blob([generatedLetter], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cover_Letter_${(companyName || 'TonyCV').replace(/\s+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    const el = document.getElementById('generated-cover-letter-preview');
    if (!el) return;
    html2pdf()
      .set({
        margin: 0.75,
        filename: `Cover_Letter_${(companyName || 'TonyCV').replace(/\s+/g, '_')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
      })
      .from(el)
      .save();
  };

  return (
    <div className="min-h-screen bg-[#FBF6EF] text-[#101114]">
      {/* Hero */}
      <div
        className="py-16 sm:py-20 px-6 text-center border-b border-[#101114]/8 relative overflow-hidden"
        style={{ background: 'linear-gradient(180deg, #E3EDDF 0%, #E7EDFF 58%, #FBF6EF 100%)' }}
      >
        <div className="relative max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-white/80 border border-[#101114]/10 rounded-full px-4 py-1.5 text-xs font-semibold text-[#1E7348] mb-5">
            <FiMessageSquare size={12} aria-hidden="true" /> Cover Letter Studio
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-extrabold tracking-tight text-[#101114] leading-tight mb-4">
            Write a Cover Letter<br />
            <span className="text-[#3569F6]">That Gets Read</span>
          </h1>
          <p className="text-[#525560] text-base sm:text-lg max-w-xl mx-auto mb-7">
            Generate a tailored, ATS-aligned cover letter from your resume highlights and job description, then copy or export to PDF.
          </p>
          <a
            href="#cover-letter-generator"
            className="inline-flex items-center gap-2 px-8 py-3.5 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold text-sm rounded-full shadow-lg transition-colors"
          >
            <span>Open Generator Below</span>
            <FiArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Interactive Cover Letter Generator */}
      <section id="cover-letter-generator" className="py-14 sm:py-16 px-4 sm:px-6 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleGenerate}
            className="lg:col-span-6 bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5"
          >
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#101114]/8">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#101114]">
                  AI Cover Letter Generator
                </h2>
                <p className="text-xs text-[#525560] mt-0.5">
                  Powered by TonyCV rewrite &amp; JD alignment endpoints
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#E7EDFF] text-[#3569F6] text-[11px] font-bold">
                Live Tool
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                  Job Title *
                </label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Full-Stack Engineer"
                  className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-4 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Google"
                  className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-4 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-4 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                  Letter Style
                </label>
                <select
                  value={letterType}
                  onChange={(e) => setLetterType(e.target.value)}
                  className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-4 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6]"
                >
                  {LETTER_TYPES.map((lt) => (
                    <option key={lt.title} value={lt.title}>
                      {lt.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                Resume Summary / Key Highlights *
              </label>
              <textarea
                rows={4}
                required
                value={resumeHighlights}
                onChange={(e) => setResumeHighlights(e.target.value)}
                placeholder="Paste your resume summary, core skills (React, Python, FastAPI), and 1–2 achievements..."
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                Job Description (Optional — improves keyword alignment)
              </label>
              <textarea
                rows={3}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste target job description requirements..."
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white resize-none"
              />
            </div>

            {error && <p role="alert" className="text-xs font-semibold text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-sm font-semibold shadow-md transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" />
                  <span>Generating Cover Letter...</span>
                </>
              ) : (
                <>
                  <FiZap size={15} aria-hidden="true" />
                  <span>Generate Cover Letter</span>
                </>
              )}
            </button>
          </form>

          {/* Output Preview */}
          <div className="lg:col-span-6 bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col justify-between min-h-[460px]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-[#101114]/8">
              <h3 className="font-display text-lg font-bold text-[#101114]">
                Generated Letter Preview
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!generatedLetter}
                  onClick={handleCopyGenerated}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F5F3EF] hover:bg-[#E7EDFF] text-xs font-semibold text-[#101114] disabled:opacity-40 cursor-pointer"
                >
                  {copiedGen ? <FiCheck size={13} className="text-[#1E7348]" /> : <FiCopy size={13} />}
                  <span>{copiedGen ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  disabled={!generatedLetter}
                  onClick={handleDownloadTxt}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F5F3EF] hover:bg-[#E7EDFF] text-xs font-semibold text-[#101114] disabled:opacity-40 cursor-pointer"
                >
                  <FiDownload size={13} />
                  <span>TXT</span>
                </button>
                <button
                  type="button"
                  disabled={!generatedLetter}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#101114] hover:bg-[#3569F6] text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  <FiDownload size={13} />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {generatedLetter ? (
              <div
                id="generated-cover-letter-preview"
                className="flex-1 bg-[#FBF6EF]/60 border border-[#101114]/8 rounded-2xl p-6 text-sm text-[#101114] leading-relaxed whitespace-pre-line font-sans"
              >
                {generatedLetter}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 bg-[#F5F3EF]/60 rounded-2xl border border-dashed border-[#101114]/14">
                <FiMessageSquare size={28} className="text-[#3569F6] mb-3" aria-hidden="true" />
                <p className="font-display font-bold text-base text-[#101114] mb-1">
                  Your tailored letter appears here
                </p>
                <p className="text-xs text-[#525560] max-w-xs leading-relaxed">
                  Fill in your target role, company, and highlights on the left and click Generate Cover Letter.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Cover Letter Types */}
      <div className="py-12 px-6 max-w-6xl mx-auto">
        <h2 className="font-display text-3xl font-extrabold text-[#101114] text-center mb-10">
          Types of Cover Letters
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {LETTER_TYPES.map((lt) => (
            <button
              key={lt.title}
              type="button"
              onClick={() => {
                setLetterType(lt.title);
                document.getElementById('cover-letter-generator')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="bg-white rounded-3xl border border-[#101114]/8 p-6 text-left hover:shadow-lg hover:border-[#3569F6]/30 transition-all cursor-pointer group"
            >
              <h3 className="font-display font-bold text-[#101114] mb-2">{lt.title}</h3>
              <p className="text-[#525560] text-sm leading-relaxed">{lt.desc}</p>
              <div className="mt-4 text-[#3569F6] text-xs font-bold flex items-center gap-1">
                Use this style <FiArrowRight size={12} />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Template Sample */}
      <div className="py-14 px-6 bg-[#F5F3EF] border-y border-[#101114]/8">
        <div className="max-w-3xl mx-auto">
          <h2 className="font-display text-3xl font-extrabold text-[#101114] text-center mb-3">
            Reference Cover Letter Template
          </h2>
          <p className="text-[#525560] text-center text-sm mb-8">
            Copy this structured template as a quick starting point.
          </p>
          <div className="relative bg-[#101114] rounded-3xl p-6 sm:p-8 text-sm font-mono text-white/85 leading-relaxed whitespace-pre-line shadow-xl">
            <button
              type="button"
              onClick={handleCopySample}
              className={`absolute top-4 right-4 flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-full transition-all cursor-pointer ${
                copied ? 'bg-[#1E7348] text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {copied ? <><FiCheck size={12} /> Copied!</> : <><FiEdit3 size={12} /> Copy</>}
            </button>
            {TEMPLATE_SAMPLE}
          </div>
        </div>
      </div>

      {/* Tips */}
      <div className="py-16 px-6 max-w-6xl mx-auto">
        <h2 className="font-display text-3xl font-extrabold text-[#101114] text-center mb-10">
          6 Cover Letter Tips That Work
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {TIPS.map((tip, i) => (
            <motion.div
              key={tip.num}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className="bg-white rounded-3xl border border-[#101114]/8 p-6 shadow-xs"
            >
              <span className="font-display text-2xl font-extrabold text-[#3569F6]">{tip.num}</span>
              <h3 className="font-display font-bold text-[#101114] mt-2 mb-2">{tip.title}</h3>
              <p className="text-[#525560] text-sm leading-relaxed">{tip.tip}</p>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Bottom CTA */}
      <div className="pb-20 px-6 max-w-5xl mx-auto">
        <div
          className="rounded-[2rem] border border-[#101114]/10 p-10 sm:p-14 text-center"
          style={{ background: 'linear-gradient(135deg, #E3EDDF 0%, #E7EDFF 55%, #EDE5F5 100%)' }}
        >
          <h2 className="font-display text-3xl font-extrabold text-[#101114] mb-3">
            Want to analyze your resume too?
          </h2>
          <p className="text-[#525560] mb-7 max-w-md mx-auto text-sm sm:text-base">
            Upload your PDF resume for instant ATS scoring, skill matching, and career roadmap suggestions.
          </p>
          <button
            type="button"
            onClick={() => navigate('/analyze')}
            className="px-8 py-4 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold text-sm rounded-full shadow-lg transition-colors cursor-pointer inline-flex items-center gap-2"
          >
            <span>Analyze My Resume</span>
            <FiArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
