import React, { useState, useEffect, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiArrowUp } from 'react-icons/fi';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

// Context & Error Handling
import { ThemeProvider } from './contexts/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';

// Layout
import PremiumNavbar from './components/layout/PremiumNavbar';
import PremiumFooter from './components/layout/PremiumFooter';
import OfflineBanner from './components/layout/OfflineBanner';

// Primary Pages (eagerly loaded for instant initial navigation)
import Home from './pages/Home';
import Analyze from './pages/Analyze';
import RegisterPopup from './components/RegisterPopup';
import api from './services/api';

// Secondary Pages (code-split via React.lazy)
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ResumeBuilderPage = lazy(() => import('./pages/ResumeBuilderPage'));
const CVPage = lazy(() => import('./pages/CVPage'));
const CoverLetterPage = lazy(() => import('./pages/CoverLetterPage'));
const CareerBlogPage = lazy(() => import('./pages/CareerBlogPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const ResumeRewritePage = lazy(() => import('./pages/ResumeRewritePage'));
const AtsScorePage = lazy(() => import('./pages/AtsScorePage'));
const JdMatchPage = lazy(() => import('./pages/JdMatchPage'));
const CareerRoadmapPage = lazy(() => import('./pages/CareerRoadmapPage'));
const InterviewSimulatorPage = lazy(() => import('./pages/InterviewSimulatorPage'));
const SalaryPredictPage = lazy(() => import('./pages/SalaryPredictPage'));
const SkillGapPage = lazy(() => import('./pages/SkillGapPage'));
const PortfolioAnalyzerPage = lazy(() => import('./pages/PortfolioAnalyzerPage'));
const ResumeHistoryPage = lazy(() => import('./pages/ResumeHistoryPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

/* ── Accessible Route Loading Skeleton ── */
function RouteSkeleton() {
  return (
    <div className="min-h-[65vh] bg-[#FBF6EF] px-4 sm:px-6 py-16">
      <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
        <div className="h-6 w-32 bg-[#101114]/10 rounded-full mx-auto" />
        <div className="h-12 w-3/4 bg-[#101114]/10 rounded-2xl mx-auto" />
        <div className="h-5 w-1/2 bg-[#101114]/8 rounded-xl mx-auto" />
        <div className="h-64 w-full bg-white border border-[#101114]/8 rounded-3xl mt-8" />
      </div>
    </div>
  );
}

/* ── Scroll-to-top on route change ── */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/* ── Floating scroll-to-top button ── */
function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const toggleVisibility = () => setVisible(window.scrollY > 400);
    toggleVisibility();
    window.addEventListener('scroll', toggleVisibility, { passive: true });
    return () => window.removeEventListener('scroll', toggleVisibility);
  }, []);

  if (!visible) return null;

  return (
    <motion.button
      initial={{ opacity: 0, y: 12, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.95 }}
      transition={{ duration: 0.2 }}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed bottom-6 right-6 z-[60] flex h-11 w-11 items-center justify-center rounded-full border border-[#101114]/12 bg-white/95 backdrop-blur text-[#101114] shadow-[0_10px_28px_rgba(16,17,20,0.12)] transition hover:-translate-y-1 hover:bg-[#101114] hover:text-white cursor-pointer"
      aria-label="Scroll to top"
    >
      <FiArrowUp size={17} />
    </motion.button>
  );
}

/* ── App Shell ── */
function AppContent({ user, handleLogout, setRegisterOpen, registerOpen, setUser }) {
  const location = useLocation();
  const hideFooter = location.pathname === '/resume-builder';

  return (
    <>
      <ScrollToTop />
      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
      />
      <div className="bg-animated" />
      <OfflineBanner />

      <PremiumNavbar
        user={user}
        onLogout={handleLogout}
        onOpenRegister={() => setRegisterOpen(true)}
      />

      <main className="relative z-10">
        <ErrorBoundary>
          <Suspense fallback={<RouteSkeleton />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/home" element={<Home />} />
              <Route path="/analyze" element={<Analyze />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/resume-builder" element={<ResumeBuilderPage />} />
              <Route path="/cv" element={<CVPage />} />
              <Route path="/cover-letter" element={<CoverLetterPage />} />
              <Route path="/career-blog" element={<CareerBlogPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/ai-rewrite" element={<ResumeRewritePage />} />
              <Route path="/ats-score" element={<AtsScorePage />} />
              <Route path="/jd-match" element={<JdMatchPage />} />
              <Route path="/career-roadmap" element={<CareerRoadmapPage />} />
              <Route path="/interview-simulator" element={<InterviewSimulatorPage />} />
              <Route path="/salary-predict" element={<SalaryPredictPage />} />
              <Route path="/skill-gap" element={<SkillGapPage />} />
              <Route path="/portfolio-analyzer" element={<PortfolioAnalyzerPage />} />
              <Route path="/resume-history" element={<ResumeHistoryPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>

      {!hideFooter && <PremiumFooter />}
      <ScrollToTopButton />

      <RegisterPopup
        isOpen={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onAuthSuccess={(u) => setUser(u)}
      />
    </>
  );
}

function App() {
  const [user, setUser] = useState(() => {
    const cached = localStorage.getItem('tonycv_user');
    return cached ? JSON.parse(cached) : null;
  });
  const [registerOpen, setRegisterOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authCode = params.get('auth_code');
    if (!authCode) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await api.post('/auth/github/exchange', { auth_code: authCode });
        if (cancelled) return;
        localStorage.setItem('tonycv_token', res.data.access_token);
        localStorage.setItem('tonycv_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
      } catch (err) {
        console.error('GitHub auth exchange failed:', err);
      } finally {
        params.delete('auth_code');
        const next = params.toString();
        const cleanUrl = `${window.location.pathname}${next ? `?${next}` : ''}${window.location.hash}`;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('tonycv_token');
    localStorage.removeItem('tonycv_user');
    setUser(null);
  };

  return (
    <ThemeProvider>
      <Router>
        <AppContent
          user={user}
          handleLogout={handleLogout}
          setRegisterOpen={setRegisterOpen}
          registerOpen={registerOpen}
          setUser={setUser}
        />
      </Router>
    </ThemeProvider>
  );
}

export default App;
