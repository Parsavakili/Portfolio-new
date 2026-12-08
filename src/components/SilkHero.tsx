import React, { useEffect, useRef } from 'react';
import './SilkHero.css';
import { SilkHeroApi } from './silkHeroEngine';

const HEADLINE_WORDS = ['Direct', 'the', 'light,', 'not', 'the', 'pixels'];

// Dashed ring radii in hundredths of a light unit for 75°, 60°, and 45° elevation
// r = 85 / tan(elevation)
const RING_75 = 22.78;
const RING_60 = 49.07;
const RING_45 = 85.0;

export const SilkHero: React.FC = () => {
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    window.SilkHero = SilkHeroApi;
    const cleanup = SilkHeroApi.mount(el);
    return () => {
      cleanup();
    };
  }, []);

  return (
    <section ref={rootRef} className="sk" data-sk="">
      {/* Live Fragment-Shader Violet Satin Canvas */}
      <canvas className="sk__canvas" aria-hidden="true" />

      {/* No-WebGL Blurred Radial Gradient Fallback */}
      <div className="sk__fallback" aria-hidden="true">
        <span className="sk__fallback-orb" />
      </div>

      {/* Top Navigation Bar */}
      <header className="sk__bar">
        <a href="#nocturne" className="sk__logo">
          <span className="sk__logo-mark" aria-hidden="true" />
          <span>Nocturne</span>
        </a>

        <nav className="sk__links" aria-label="Primary">
          <a href="#materials" className="sk__link">
            Materials
          </a>
          <a href="#rigs" className="sk__link">
            Light Rigs
          </a>
          <a href="#showcase" className="sk__link">
            Showcase
          </a>
          <a href="#docs" className="sk__link">
            Docs
          </a>
        </nav>

        <a href="#login" className="sk__login">
          Log in
        </a>
      </header>

      {/* Lower Stage: Calm Copy Corner (Left) + Miniature Key Light Inspector (Right) */}
      <div className="sk__stage">
        <div className="sk__main">
          <div className="sk__chip">
            <span className="sk__chip-badge">New</span>
            <span>New: Light rigs you can drag into any scene</span>
          </div>

          <h1 className="sk__title">
            {HEADLINE_WORDS.map((word, idx) => (
              <React.Fragment key={`${word}-${idx}`}>
                <span
                  className="sk__word"
                  style={{ '--sk-w': idx } as React.CSSProperties}
                >
                  {word}
                </span>
                {idx < HEADLINE_WORDS.length - 1 ? ' ' : null}
              </React.Fragment>
            ))}
          </h1>

          <p className="sk__lead">
            Nocturne renders physically lit motion backgrounds in real time—steered
            by studio key lights that slide across folds, catch every ridge, and
            export cleanly to your product.
          </p>

          <div className="sk__actions">
            <a href="#start" className="sk__btn sk__btn--solid">
              Start for free
            </a>
            <a href="#pricing" className="sk__btn sk__btn--glass">
              See pricing
            </a>
          </div>
        </div>

        {/* Miniature Key Light Stage Plot Inspector */}
        <div className="sk__inspector-wrap">
          <aside className="sk__inspector" aria-label="Key light inspector">
            <div className="sk__inspector-head">
              <span className="sk__inspector-title">Key light</span>
              <span className="sk__inspector-hint">Drag to aim</span>
            </div>

            <div
              className="sk__pad"
              role="slider"
              tabIndex={0}
              aria-label="Key light"
              aria-valuemin={0}
              aria-valuemax={359}
              aria-valuenow={57}
              aria-valuetext="Upper right, elevation 46 degrees"
            >
              <span className="sk__pad-pool" data-sk-pool="" aria-hidden="true" />

              <svg
                className="sk__pad-svg"
                viewBox="-90 -75 180 150"
                aria-hidden="true"
              >
                {/* Dashed elevation rings: 75°, 60°, and 45° */}
                <circle
                  cx="0"
                  cy="0"
                  r={RING_45}
                  fill="none"
                  stroke="rgba(246, 242, 255, 0.13)"
                  strokeWidth="0.9"
                  strokeDasharray="2.6 3.2"
                />
                <circle
                  cx="0"
                  cy="0"
                  r={RING_60}
                  fill="none"
                  stroke="rgba(246, 242, 255, 0.16)"
                  strokeWidth="0.9"
                  strokeDasharray="2.6 3.2"
                />
                <circle
                  cx="0"
                  cy="0"
                  r={RING_75}
                  fill="none"
                  stroke="rgba(246, 242, 255, 0.2)"
                  strokeWidth="0.9"
                  strokeDasharray="2.2 2.8"
                />

                {/* Edge midpoint ticks */}
                <line
                  x1="0"
                  y1="-75"
                  x2="0"
                  y2="-69.5"
                  stroke="rgba(246, 242, 255, 0.32)"
                  strokeWidth="1"
                />
                <line
                  x1="0"
                  y1="75"
                  x2="0"
                  y2="69.5"
                  stroke="rgba(246, 242, 255, 0.32)"
                  strokeWidth="1"
                />
                <line
                  x1="-90"
                  y1="0"
                  x2="-84.5"
                  y2="0"
                  stroke="rgba(246, 242, 255, 0.32)"
                  strokeWidth="1"
                />
                <line
                  x1="90"
                  y1="0"
                  x2="84.5"
                  y2="0"
                  stroke="rgba(246, 242, 255, 0.32)"
                  strokeWidth="1"
                />

                {/* Center plus mark for the fabric */}
                <line
                  x1="-4.2"
                  y1="0"
                  x2="4.2"
                  y2="0"
                  stroke="rgba(246, 242, 255, 0.45)"
                  strokeWidth="1"
                />
                <line
                  x1="0"
                  y1="-4.2"
                  x2="0"
                  y2="4.2"
                  stroke="rgba(246, 242, 255, 0.45)"
                  strokeWidth="1"
                />

                {/* Beam line from fabric center to key light */}
                <line
                  data-sk-beam=""
                  x1="0"
                  y1="0"
                  x2="70"
                  y2="-45"
                  stroke="rgba(240, 222, 255, 0.62)"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                />
              </svg>

              <span className="sk__pad-bulb" data-sk-bulb="" aria-hidden="true" />
            </div>

            <dl className="sk__readouts">
              <div className="sk__readout">
                <dt>From</dt>
                <dd data-sk-from="">Upper right</dd>
              </div>
              <div className="sk__readout">
                <dt>Elevation</dt>
                <dd data-sk-elevation="">46°</dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </section>
  );
};
