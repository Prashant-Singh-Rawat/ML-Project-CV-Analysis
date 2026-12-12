import { useState, useEffect, useCallback } from 'react';
import { HERO_STATES, HERO_CYCLE_MS } from '../components/home/heroConfig';

/**
 * Central animation clock for the hero rotating headline and dynamic gradient theme.
 * - Cycles every 1850ms.
 * - Pauses automatically when the browser tab is hidden.
 * - Respects prefers-reduced-motion.
 */
export function useHeroClock(intervalMs = HERO_CYCLE_MS) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [resetToken, setResetToken] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      setIsPaused(document.hidden);
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    if (reducedMotion || isPaused) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_STATES.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, reducedMotion, isPaused, resetToken]);

  const selectIndex = useCallback((idx) => {
    if (idx >= 0 && idx < HERO_STATES.length) {
      setActiveIndex(idx);
      setResetToken((t) => t + 1);
    }
  }, []);

  return {
    activeIndex,
    activeState: HERO_STATES[activeIndex],
    states: HERO_STATES,
    isPaused: isPaused || reducedMotion,
    reducedMotion,
    selectIndex,
  };
}
