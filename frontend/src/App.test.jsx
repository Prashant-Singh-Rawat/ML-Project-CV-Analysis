import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AnimatedHero from './components/home/AnimatedHero';
import CurvedStatsSection from './components/home/CurvedStatsSection';
import PremiumNavbar from './components/layout/PremiumNavbar';
import NotFoundPage from './pages/NotFoundPage';
import { ThemeProvider } from './contexts/ThemeContext';
import { useHeroClock } from './hooks/useHeroClock';
import { HERO_CYCLE_MS } from './components/home/heroConfig';

function ClockHarness() {
  const { activeState, isPaused } = useHeroClock(HERO_CYCLE_MS);
  return (
    <div>
      <span data-testid="clock-word">{activeState.word}</span>
      <span data-testid="clock-paused">{String(isPaused)}</span>
    </div>
  );
}

describe('TonyCV Redesigned UI', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    globalThis.IntersectionObserver = class IntersectionObserver {
      constructor() {}
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('cycles the central hero clock through Analyze, Build, Match, Grow and pauses when hidden', () => {
    vi.useFakeTimers();
    let hiddenValue = false;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hiddenValue,
    });

    render(<ClockHarness />);

    expect(screen.getByTestId('clock-word').textContent).toBe('Analyze');

    act(() => {
      vi.advanceTimersByTime(HERO_CYCLE_MS);
    });
    expect(screen.getByTestId('clock-word').textContent).toBe('Build');

    act(() => {
      vi.advanceTimersByTime(HERO_CYCLE_MS);
    });
    expect(screen.getByTestId('clock-word').textContent).toBe('Match');

    act(() => {
      vi.advanceTimersByTime(HERO_CYCLE_MS);
    });
    expect(screen.getByTestId('clock-word').textContent).toBe('Grow');

    // Pause when tab becomes hidden
    hiddenValue = true;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByTestId('clock-paused').textContent).toBe('true');

    act(() => {
      vi.advanceTimersByTime(HERO_CYCLE_MS * 2);
    });
    expect(screen.getByTestId('clock-word').textContent).toBe('Grow');
  });

  it('renders AnimatedHero, supports state selection, and triggers CTA callbacks', async () => {
    const onAnalyzeClick = vi.fn();
    const onExploreBuilder = vi.fn();

    render(
      <AnimatedHero
        onAnalyzeClick={onAnalyzeClick}
        onExploreBuilder={onExploreBuilder}
      />
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Analyze');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('your potential');

    fireEvent.click(screen.getByRole('tab', { name: 'Build' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Build');
      expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('your future');
    });

    fireEvent.click(screen.getByRole('button', { name: /Analyze My Resume/i }));
    expect(onAnalyzeClick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Explore CV Builder/i }));
    expect(onExploreBuilder).toHaveBeenCalledTimes(1);
  });

  it('respects prefers-reduced-motion and stops auto-cycling', () => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    render(<AnimatedHero onAnalyzeClick={() => {}} onExploreBuilder={() => {}} />);

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Analyze');
  });

  it('renders CurvedStatsSection with verified capability highlights', () => {
    render(<CurvedStatsSection />);
    expect(screen.getByText(/Better resumes\. Smarter opportunities\./i)).toBeTruthy();
    expect(screen.getByText('AI Resume Analysis')).toBeTruthy();
    expect(screen.getByText('ATS Compatibility')).toBeTruthy();
    expect(screen.getByText('Intelligent Job Matching')).toBeTruthy();
  });

  it('renders PremiumNavbar with expected links, search, theme toggle, and Get Started CTA', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <PremiumNavbar user={null} onLogout={() => {}} onOpenRegister={() => {}} />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Resume')).toBeTruthy();
    expect(screen.getByText('CV Builder')).toBeTruthy();
    expect(screen.getByText('Career')).toBeTruthy();
    expect(screen.getByText('Cover Letter')).toBeTruthy();
    expect(screen.getByText('Blog')).toBeTruthy();
    expect(screen.getByText('About')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Search CV tools/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Switch to dark mode/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Get Started/i })).toBeTruthy();
  });

  it('renders custom 404 page with navigation links', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(screen.getByText('404')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Back to Home/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Analyze Resume/i })).toBeTruthy();
  });
});
