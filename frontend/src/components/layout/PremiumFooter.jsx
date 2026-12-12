import React from 'react';
import { Link } from 'react-router-dom';
import { FiArrowUpRight, FiGithub, FiMail, FiBookOpen } from 'react-icons/fi';
import { TonyCVLogoMark } from './PremiumNavbar';

export default function PremiumFooter() {
  return (
    <footer className="relative z-10 bg-[#101114] text-[#F5F3EF] border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <TonyCVLogoMark size={34} />
              <span className="font-display text-xl font-extrabold tracking-tight text-white">
                Tony<span className="text-[#6B93FF]">CV</span>
              </span>
            </Link>
            <p className="text-sm text-white/65 leading-relaxed max-w-sm">
              AI-powered resume intelligence and career development platform built with React, FastAPI, NLP, and semantic matching.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="https://github.com/Prashant-Singh-Rawat/ML-Project-CV-Analysis"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/8 hover:bg-white/14 text-xs font-medium text-white transition-colors"
              >
                <FiGithub size={14} aria-hidden="true" />
                <span>GitHub Repository</span>
                <FiArrowUpRight size={12} aria-hidden="true" />
              </a>
              <a
                href="https://tonycv-backend.onrender.com/docs"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/8 hover:bg-white/14 text-xs font-medium text-white transition-colors"
              >
                <FiBookOpen size={14} aria-hidden="true" />
                <span>API Docs</span>
                <FiArrowUpRight size={12} aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Resume Intelligence */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">Resume Suite</h3>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li><Link to="/analyze" className="hover:text-white transition-colors">AI Resume Analyzer</Link></li>
              <li><Link to="/ats-score" className="hover:text-white transition-colors">ATS Score Checker</Link></li>
              <li><Link to="/ai-rewrite" className="hover:text-white transition-colors">AI Rewrite Assistant</Link></li>
              <li><Link to="/jd-match" className="hover:text-white transition-colors">JD Matcher</Link></li>
              <li><Link to="/resume-history" className="hover:text-white transition-colors">Analysis History</Link></li>
            </ul>
          </div>

          {/* Builders & Career */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">Builders &amp; Career</h3>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li><Link to="/resume-builder" className="hover:text-white transition-colors">Resume Builder</Link></li>
              <li><Link to="/cv" className="hover:text-white transition-colors">Academic &amp; Pro CV Builder</Link></li>
              <li><Link to="/cover-letter" className="hover:text-white transition-colors">Cover Letter Studio</Link></li>
              <li><Link to="/career-roadmap" className="hover:text-white transition-colors">Career Roadmap</Link></li>
              <li><Link to="/skill-gap" className="hover:text-white transition-colors">Skill Gap Analysis</Link></li>
            </ul>
          </div>

          {/* Resources & Contact */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">Resources &amp; Contact</h3>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li><Link to="/portfolio-analyzer" className="hover:text-white transition-colors">Portfolio Analyzer</Link></li>
              <li><Link to="/interview-simulator" className="hover:text-white transition-colors">Interview Simulator</Link></li>
              <li><Link to="/salary-predict" className="hover:text-white transition-colors">Salary Predictor</Link></li>
              <li><Link to="/career-blog" className="hover:text-white transition-colors">Career Blog &amp; Guides</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">About TonyCV</Link></li>
            </ul>
            <div className="pt-2">
              <a
                href="mailto:rawatnaksh67@gmail.com"
                className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white transition-colors"
              >
                <FiMail size={13} aria-hidden="true" />
                <span>rawatnaksh67@gmail.com</span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/45">
          <p>© {new Date().getFullYear()} TonyCV. Built with React, FastAPI &amp; scikit-learn.</p>
          <div className="flex items-center gap-5">
            <Link to="/about" className="hover:text-white transition-colors">Architecture &amp; Mission</Link>
            <a
              href="https://github.com/Prashant-Singh-Rawat/ML-Project-CV-Analysis/blob/main/LICENSE"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              MIT License
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
