import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FiMenu,
  FiX,
  FiChevronDown,
  FiArrowRight,
  FiFileText,
  FiBarChart2,
  FiClock,
  FiEdit3,
  FiAward,
  FiTarget,
  FiCompass,
  FiTrendingUp,
  FiGlobe,
  FiMic,
  FiDollarSign,
  FiUser,
  FiLogOut,
  FiSearch,
  FiSun,
  FiMoon,
} from 'react-icons/fi';
import { useTheme } from '../../contexts/ThemeContext';

const SEARCHABLE_RESOURCES = [
  { title: 'AI Resume Analyzer', desc: 'Upload PDF & get ML hiring probability + ATS feedback', to: '/analyze', category: 'Resume' },
  { title: 'ATS Score Checker', desc: '0–100 ATS compatibility breakdown & fixes', to: '/ats-score', category: 'Resume' },
  { title: 'AI Rewrite Assistant', desc: 'Upgrade resume bullets with high-impact phrasing', to: '/ai-rewrite', category: 'Resume' },
  { title: 'Resume Builder', desc: 'Interactive multi-panel resume editor & PDF export', to: '/resume-builder', category: 'Builder' },
  { title: 'CV Builder & Guide', desc: 'Academic & international Curriculum Vitae studio', to: '/cv', category: 'Builder' },
  { title: 'Job Description Matcher', desc: 'Semantic comparison against target job descriptions', to: '/jd-match', category: 'Matching' },
  { title: 'Cover Letter Generator', desc: 'Craft tailored cover letters & copy/download', to: '/cover-letter', category: 'Writing' },
  { title: 'Career Roadmap', desc: 'Personalized milestone roadmap for your target role', to: '/career-roadmap', category: 'Career' },
  { title: 'Skill Gap Analysis', desc: 'Missing skills & curated learning links', to: '/skill-gap', category: 'Career' },
  { title: 'Portfolio Analyzer', desc: 'GitHub & developer presence intelligence', to: '/portfolio-analyzer', category: 'Career' },
  { title: 'Interview Simulator', desc: 'Practice technical, HR & behavioral answers', to: '/interview-simulator', category: 'Career' },
  { title: 'Salary Predictor', desc: 'Compensation estimates by role, skills & location', to: '/salary-predict', category: 'Career' },
  { title: 'Resume Version History', desc: 'Compare saved resume analyses over time', to: '/resume-history', category: 'History' },
  { title: 'Career Blog & Guides', desc: 'Resume tips, ATS guides & interview advice', to: '/career-blog', category: 'Resources' },
  { title: 'About TonyCV', desc: 'Architecture, design principles & mission', to: '/about', category: 'Resources' },
];

/* ── TonyCV Intelligent AI Logo Mark ── */
export function TonyCVLogoMark({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="tonycv-mark-bg" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#101114" />
          <stop offset="100%" stopColor="#263B7A" />
        </linearGradient>
        <linearGradient id="tonycv-mark-accent" x1="10" y1="8" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="50%" stopColor="#3569F6" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#tonycv-mark-bg)" />
      <rect x="2" y="2" width="32" height="32" rx="9.5" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
      <path
        d="M11.5 10.5C11.5 9.67157 12.1716 9 13 9H19.5L24.5 14V25.5C24.5 26.3284 23.8284 27 23 27H13C12.1716 27 11.5 26.3284 11.5 25.5V10.5Z"
        stroke="rgba(255,255,255,0.85)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M18 15.2L19.1 18.1L22 19.2L19.1 20.3L18 23.2L16.9 20.3L14 19.2L16.9 18.1L18 15.2Z"
        fill="url(#tonycv-mark-accent)"
      />
    </svg>
  );
}

/* ── Accessible Dropdown Menu ── */
function NavDropdown({ label, items, isActive }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const itemRefs = useRef([]);
  const menuId = `nav-menu-${label.toLowerCase().replace(/\s+/g, '-')}`;
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (open && activeIndex >= 0) {
      itemRefs.current[activeIndex]?.focus();
    }
  }, [open, activeIndex]);

  const closeMenu = (restoreFocus = true) => {
    setOpen(false);
    setActiveIndex(-1);
    if (restoreFocus) buttonRef.current?.focus();
  };

  const openMenu = (index = 0) => {
    setOpen(true);
    setActiveIndex(index);
  };

  const onTriggerKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu(0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu(items.length - 1);
    } else if (e.key === 'Escape') {
      closeMenu();
    }
  };

  const onMenuKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % items.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + items.length) % items.length);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(items.length - 1);
      return;
    }
    if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? closeMenu(false) : openMenu(0))}
        onKeyDown={onTriggerKeyDown}
        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[13.5px] font-medium transition-colors cursor-pointer ${
          isActive || open
            ? 'text-[#101114] bg-[#101114]/[0.06]'
            : 'text-[#525560] hover:text-[#101114] hover:bg-[#101114]/[0.04]'
        }`}
      >
        <span>{label}</span>
        <FiChevronDown
          size={13}
          className={`transition-transform duration-200 ${open ? 'rotate-180 text-[#3569F6]' : 'opacity-70'}`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="menu"
            aria-label={label}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onKeyDown={onMenuKeyDown}
            className="absolute top-full left-0 mt-2.5 w-64 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#101114]/10 shadow-[0_20px_48px_rgba(16,17,20,0.12)] p-1.5 z-50"
          >
            {items.map((item, index) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  type="button"
                  role="menuitem"
                  tabIndex={activeIndex === index ? 0 : -1}
                  onClick={() => {
                    navigate(item.to);
                    closeMenu(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm text-[#101114] hover:bg-[#E7EDFF]/70 focus:bg-[#E7EDFF]/70 focus:outline-none transition-colors flex items-start gap-3 group cursor-pointer"
                >
                  {Icon && (
                    <span className="mt-0.5 w-7 h-7 rounded-lg bg-[#F5F3EF] group-hover:bg-white flex items-center justify-center text-[#3569F6] shrink-0 transition-colors">
                      <Icon size={14} aria-hidden="true" />
                    </span>
                  )}
                  <span className="flex flex-col">
                    <span className="font-semibold text-[13px] leading-tight">{item.label}</span>
                    {item.desc && (
                      <span className="text-[11px] text-[#787B87] mt-0.5 leading-snug">{item.desc}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function PremiumNavbar({ user, onLogout, onOpenRegister }) {
  const [mobileOpenPath, setMobileOpenPath] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const [profileOpenPath, setProfileOpenPath] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const profileRef = useRef(null);
  const searchInputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();

  const mobileOpen = mobileOpenPath === location.pathname;
  const profileOpen = profileOpenPath === location.pathname;
  const setMobileOpen = (updater) => {
    setMobileOpenPath((prev) => {
      const current = prev === location.pathname;
      const next = typeof updater === 'function' ? updater(current) : updater;
      return next ? location.pathname : null;
    });
  };
  const setProfileOpen = (updater) => {
    setProfileOpenPath((prev) => {
      const current = prev === location.pathname;
      const next = typeof updater === 'function' ? updater(current) : updater;
      return next ? location.pathname : null;
    });
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpenPath(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Debounce search query (160ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery.trim().toLowerCase()), 160);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Ctrl+K / Cmd+K global search shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  const filteredSearchResults = useMemo(() => {
    if (!debouncedQuery) return SEARCHABLE_RESOURCES.slice(0, 6);
    return SEARCHABLE_RESOURCES.filter(
      (item) =>
        item.title.toLowerCase().includes(debouncedQuery) ||
        item.desc.toLowerCase().includes(debouncedQuery) ||
        item.category.toLowerCase().includes(debouncedQuery)
    );
  }, [debouncedQuery]);

  const resumeDropItems = [
    { label: 'Upload & Analyze', desc: 'Full AI scoring & hiring fit', to: '/analyze', icon: FiBarChart2 },
    { label: 'ATS Score Checker', desc: '0–100 ATS compatibility scan', to: '/ats-score', icon: FiAward },
    { label: 'AI Rewrite Assistant', desc: 'Upgrade impact & phrasing', to: '/ai-rewrite', icon: FiEdit3 },
    { label: 'Version History', desc: 'Review past resume analyses', to: '/resume-history', icon: FiClock },
  ];

  const cvBuilderDropItems = [
    { label: 'Resume Builder', desc: 'Interactive live builder & PDF export', to: '/resume-builder', icon: FiFileText },
    { label: 'CV Builder & Guide', desc: 'Academic & international CV suite', to: '/cv', icon: FiFileText },
    { label: 'JD Matcher', desc: 'Compare resume against target job', to: '/jd-match', icon: FiTarget },
  ];

  const careerDropItems = [
    { label: 'Career Roadmap', desc: 'Personalized growth milestones', to: '/career-roadmap', icon: FiCompass },
    { label: 'Skill Gap Analysis', desc: 'Missing skills & learning paths', to: '/skill-gap', icon: FiTrendingUp },
    { label: 'Portfolio Analyzer', desc: 'GitHub & multi-platform audit', to: '/portfolio-analyzer', icon: FiGlobe },
    { label: 'Interview Simulator', desc: 'Technical & HR practice feedback', to: '/interview-simulator', icon: FiMic },
    { label: 'Salary Predictor', desc: 'Role & location compensation range', to: '/salary-predict', icon: FiDollarSign },
  ];

  const isResumeActive = ['/analyze', '/ats-score', '/ai-rewrite', '/resume-history'].includes(location.pathname);
  const isBuilderActive = ['/resume-builder', '/cv', '/jd-match'].includes(location.pathname);
  const isCareerActive = [
    '/career-roadmap',
    '/skill-gap',
    '/portfolio-analyzer',
    '/interview-simulator',
    '/salary-predict',
  ].includes(location.pathname);

  const navLinkClass = (path) =>
    `px-2.5 py-1.5 rounded-full text-[13.5px] font-medium transition-colors whitespace-nowrap ${
      location.pathname === path
        ? 'text-[#101114] bg-[#101114]/[0.06]'
        : 'text-[#525560] hover:text-[#101114] hover:bg-[#101114]/[0.04]'
    }`;

  return (
    <>
      <header
        className={`sticky top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-[#FBF6EF]/88 backdrop-blur-xl border-b border-[#101114]/10 shadow-[0_6px_28px_rgba(16,17,20,0.05)]'
            : 'bg-[#FBF6EF]/72 backdrop-blur-md border-b border-[#101114]/[0.06]'
        }`}
      >
        <nav aria-label="Primary Navigation" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-3">
          {/* Left: TonyCV Brand */}
          <Link
            to="/"
            className="flex items-center gap-2.5 group shrink-0 focus-visible:rounded-xl"
            aria-label="TonyCV Home"
          >
            <TonyCVLogoMark size={34} />
            <span className="font-display text-[20px] font-extrabold tracking-[-0.03em] text-[#101114]">
              Tony<span className="text-[#3569F6]">CV</span>
            </span>
          </Link>

          {/* Center/Right Desktop Navigation */}
          <div className="hidden xl:flex items-center gap-0.5">
            <Link to="/" className={navLinkClass('/')}>
              Home
            </Link>
            <NavDropdown label="Resume" items={resumeDropItems} isActive={isResumeActive} />
            <NavDropdown label="CV Builder" items={cvBuilderDropItems} isActive={isBuilderActive} />
            <NavDropdown label="Career" items={careerDropItems} isActive={isCareerActive} />
            <Link to="/cover-letter" className={navLinkClass('/cover-letter')}>
              Cover Letter
            </Link>
            <Link to="/career-blog" className={navLinkClass('/career-blog')}>
              Blog
            </Link>
            <Link to="/about" className={navLinkClass('/about')}>
              About
            </Link>
          </div>

          {/* Right Actions: Global Search, Theme Toggle, Login/Profile, Get Started CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search CV tools and resources"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-full border border-[#101114]/12 bg-white/80 hover:bg-white text-xs font-medium text-[#525560] hover:text-[#101114] transition-colors cursor-pointer"
            >
              <FiSearch size={14} aria-hidden="true" />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#F5F3EF] text-[#787B87]">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="p-2.5 rounded-full border border-[#101114]/12 bg-white/80 hover:bg-white text-[#101114] transition-colors cursor-pointer"
            >
              {theme === 'light' ? <FiMoon size={15} aria-hidden="true" /> : <FiSun size={15} aria-hidden="true" />}
            </button>

            {user ? (
              <div ref={profileRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setProfileOpen((o) => !o)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full border border-[#101114]/12 bg-white/80 hover:bg-white text-[13px] font-semibold text-[#101114] transition-colors cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-[#E7EDFF] text-[#3569F6] flex items-center justify-center text-xs font-bold">
                    {(user.name || 'U').charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[100px] truncate">{user.name || 'Profile'}</span>
                  <FiChevronDown size={13} className={`transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-[#101114]/10 shadow-xl p-1.5 z-50"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          navigate('/resume-history');
                          setProfileOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 rounded-xl text-[13px] font-medium text-[#101114] hover:bg-[#F5F3EF] flex items-center gap-2.5 cursor-pointer"
                      >
                        <FiClock size={14} className="text-[#3569F6]" />
                        Resume History
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          navigate('/analyze');
                          setProfileOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 rounded-xl text-[13px] font-medium text-[#101114] hover:bg-[#F5F3EF] flex items-center gap-2.5 cursor-pointer"
                      >
                        <FiUser size={14} className="text-[#3569F6]" />
                        Analyze Resume
                      </button>
                      <div className="my-1 border-t border-[#101114]/8" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          onLogout();
                        }}
                        className="w-full text-left px-3.5 py-2 rounded-xl text-[13px] font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <FiLogOut size={14} />
                        Sign Out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenRegister}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13.5px] font-semibold text-[#101114] border border-[#101114]/14 bg-white/80 hover:bg-white transition-colors cursor-pointer"
              >
                Login
              </button>
            )}

            <Link
              to="/analyze"
              className="hidden sm:inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-full text-[13.5px] font-semibold text-white bg-[#101114] hover:bg-[#3569F6] shadow-[0_6px_18px_rgba(16,17,20,0.16)] transition-all hover:-translate-y-0.5"
            >
              <span>Get Started</span>
              <FiArrowRight size={14} aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="xl:hidden p-2.5 rounded-full border border-[#101114]/12 bg-white/80 text-[#101114] hover:bg-white transition-colors cursor-pointer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-primary-nav"
            >
              {mobileOpen ? <FiX size={18} aria-hidden="true" /> : <FiMenu size={18} aria-hidden="true" />}
            </button>
          </div>
        </nav>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              id="mobile-primary-nav"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="xl:hidden border-t border-[#101114]/10 bg-[#FBF6EF]/98 backdrop-blur-xl overflow-hidden"
            >
              <div className="max-w-7xl mx-auto px-4 py-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { label: 'Home', to: '/' },
                    { label: 'Analyze Resume', to: '/analyze' },
                    { label: 'ATS Score', to: '/ats-score' },
                    { label: 'AI Rewrite', to: '/ai-rewrite' },
                    { label: 'Resume Builder', to: '/resume-builder' },
                    { label: 'CV Builder', to: '/cv' },
                    { label: 'JD Matcher', to: '/jd-match' },
                    { label: 'Career Roadmap', to: '/career-roadmap' },
                    { label: 'Skill Gap', to: '/skill-gap' },
                    { label: 'Portfolio', to: '/portfolio-analyzer' },
                    { label: 'Interview Prep', to: '/interview-simulator' },
                    { label: 'Salary Predict', to: '/salary-predict' },
                    { label: 'Cover Letter', to: '/cover-letter' },
                    { label: 'Blog', to: '/career-blog' },
                    { label: 'About', to: '/about' },
                    { label: 'History', to: '/resume-history' },
                  ].map((item) => (
                    <button
                      key={`${item.to}-${item.label}`}
                      type="button"
                      onClick={() => navigate(item.to)}
                      className={`text-left px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                        location.pathname === item.to
                          ? 'bg-[#101114] text-white'
                          : 'bg-white/80 text-[#101114] border border-[#101114]/8 hover:bg-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#101114]/10 flex flex-col sm:flex-row gap-2.5">
                  {user ? (
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full sm:w-auto px-5 py-3 rounded-full text-sm font-semibold text-red-600 bg-white border border-red-200"
                    >
                      Sign Out ({user.name})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        onOpenRegister();
                      }}
                      className="w-full sm:w-auto px-5 py-3 rounded-full text-sm font-semibold text-[#101114] bg-white border border-[#101114]/15"
                    >
                      Login / Register
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/analyze')}
                    className="w-full sm:flex-1 px-5 py-3 rounded-full text-sm font-semibold text-white bg-[#101114] hover:bg-[#3569F6] transition-colors flex items-center justify-center gap-2"
                  >
                    <span>Get Started</span>
                    <FiArrowRight size={15} />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Global Search Modal */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setSearchOpen(false)}
            className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 px-4"
            role="dialog"
            aria-modal="true"
            aria-label="Global resource search"
          >
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl bg-white border border-[#101114]/12 rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-3 px-5 py-4 border-b border-[#101114]/8">
                <FiSearch size={18} className="text-[#3569F6] shrink-0" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search resume tools, ATS checker, career roadmap..."
                  className="flex-1 bg-transparent text-sm text-[#101114] placeholder-[#787B87] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="p-1.5 rounded-full hover:bg-[#F5F3EF] text-[#525560] cursor-pointer"
                >
                  <FiX size={16} />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto p-2.5 space-y-1">
                {filteredSearchResults.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#787B87]">No matching tools found.</p>
                ) : (
                  filteredSearchResults.map((res) => (
                    <button
                      key={res.to + res.title}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        navigate(res.to);
                      }}
                      className="w-full text-left px-4 py-3 rounded-2xl hover:bg-[#E7EDFF]/60 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-sm text-[#101114]">{res.title}</div>
                        <div className="text-xs text-[#525560]">{res.desc}</div>
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F5F3EF] text-[#525560] shrink-0">
                        {res.category}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
