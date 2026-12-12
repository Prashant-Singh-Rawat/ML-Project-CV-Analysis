import React from 'react';
import { HERO_STATES } from './heroConfig';

/**
 * Stacked dynamic pastel gradient layers with slow radial glow drift
 * and an SVG fractalNoise grain texture overlay.
 */
export default function GradientBackground({ activeIndex, isPaused }) {
  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none ${
        isPaused ? 'hero-paused' : ''
      }`}
      aria-hidden="true"
    >
      {/* Stacked state layers cross-faded via opacity for silky GPU transitions */}
      {HERO_STATES.map((state, idx) => {
        const isActive = idx === activeIndex;
        return (
          <div
            key={state.id}
            className="absolute inset-0 transition-opacity duration-1000 ease-in-out"
            style={{ opacity: isActive ? 1 : 0 }}
          >
            {/* Base vertical gradient */}
            <div
              className="absolute inset-0"
              style={{ background: state.gradient.base }}
            />

            {/* Large primary radial glow with slow drift */}
            <div
              className="absolute -inset-[12%] animate-hero-drift"
              style={{ background: state.gradient.radialPrimary }}
            />

            {/* Secondary soft radial glow with counter-drift */}
            <div
              className="absolute -inset-[12%] animate-hero-drift-reverse"
              style={{ background: state.gradient.radialSecondary }}
            />
          </div>
        );
      })}

      {/* Soft cream vignette at bottom edge before curved notch */}
      <div
        className="absolute inset-x-0 bottom-0 h-32"
        style={{
          background:
            'linear-gradient(180deg, rgba(251,246,239,0) 0%, rgba(251,246,239,0.55) 100%)',
        }}
      />

      {/* Lightweight inline SVG grain texture */}
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.045] mix-blend-multiply"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="tonycv-hero-noise">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#tonycv-hero-noise)" />
      </svg>
    </div>
  );
}
