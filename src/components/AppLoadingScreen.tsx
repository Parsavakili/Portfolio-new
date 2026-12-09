import React, { useEffect, useState } from 'react';
import type { ViewMode } from '../store/useSpaceStore';
import { useBodyScrollLock } from '../utils/scrollLock';

interface AppLoadingScreenProps {
  visible: boolean;
  progress: number;
  isFa: boolean;
  theme: 'dark' | 'light';
  viewMode: ViewMode;
}

const PULSE_NOTES_EN = [
  'Tap the microchip to send a pulse',
  'Signal pulse sent across PCB traces',
  'Oscilloscope harmonic locked',
  'Synchronizing peripheral buses',
];

const PULSE_NOTES_FA = [
  'برای ارسال پالس روی تراشه کلیک کنید',
  'پالس سیگنال روی مسیرهای برد ارسال شد',
  'فرکانس نوسان‌سنج همگام‌سازی شد',
  'گذرگاه‌های جانبی در حال آماده‌سازی',
];

const WAVE_BARS = [
  { delay: '0ms', color: '#00E5FF' },
  { delay: '120ms', color: '#00E5FF' },
  { delay: '240ms', color: '#10B981' },
  { delay: '360ms', color: '#00E5FF' },
  { delay: '480ms', color: '#10B981' },
  { delay: '600ms', color: '#00E5FF' },
  { delay: '720ms', color: '#10B981' },
];

/**
 * Lightweight full-viewport loading curtain displayed until the initial view,
 * site settings, and document resources finish loading.
 * Uses pure inline SVG + GPU-compositor CSS animations with interactive pulse feedback.
 */
export const AppLoadingScreen: React.FC<AppLoadingScreenProps> = ({
  visible,
  progress,
  isFa,
  theme,
  viewMode,
}) => {
  const [shouldRender, setShouldRender] = useState(visible);
  const [exiting, setExiting] = useState(false);
  const [pulseCount, setPulseCount] = useState(0);
  const [surgeActive, setSurgeActive] = useState(false);

  // Lock background scroll strictly while overlay is actively visible
  useBodyScrollLock(shouldRender && !exiting);

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      setExiting(false);
      return;
    }
    setExiting(true);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
    }, 340);
    return () => window.clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!surgeActive) return;
    const timer = window.setTimeout(() => setSurgeActive(false), 650);
    return () => window.clearTimeout(timer);
  }, [surgeActive]);

  if (!shouldRender) return null;

  const isDarkSurface = viewMode === '3D' || theme === 'dark';
  const clampedProgress = Math.max(4, Math.min(100, Math.round(progress)));
  const notes = isFa ? PULSE_NOTES_FA : PULSE_NOTES_EN;
  const currentNote = notes[pulseCount % notes.length];

  const handleChipPulse = () => {
    setPulseCount((prev) => prev + 1);
    setSurgeActive(true);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
      className={`fixed inset-0 z-[70] flex items-center justify-center p-6 transition-opacity duration-300 ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      } ${
        isDarkSurface
          ? 'bg-[#02040a] text-slate-100'
          : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Subtle static PCB grid & ambient radial aura */}
      <div
        aria-hidden="true"
        className="pcb-grid-bg pointer-events-none absolute inset-0 opacity-60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-80 w-80 rounded-full opacity-25 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(0,229,255,0.42) 0%, rgba(16,185,129,0.16) 55%, transparent 75%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-xs flex-col items-center gap-5 text-center">
        {/* Interactive PCB Microchip & Signal Orbit Animation */}
        <div className="relative flex items-center justify-center">
          {pulseCount > 0 && (
            <span
              key={pulseCount}
              aria-hidden="true"
              className="pv-loader-ripple pointer-events-none absolute h-24 w-24 rounded-full border-2 border-cyan-400/75"
            />
          )}

          <button
            type="button"
            onClick={handleChipPulse}
            aria-label={currentNote}
            title={currentNote}
            className="group relative flex h-36 w-36 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
          >
            <span className="pv-loader-float flex items-center justify-center">
              <svg
                width="144"
                height="144"
                viewBox="0 0 144 144"
                fill="none"
                aria-hidden="true"
                className="transition-transform duration-200 group-hover:scale-[1.03] group-active:scale-[0.96]"
              >
              {/* Outer guide track */}
              <circle
                cx="72"
                cy="72"
                r="64"
                stroke="#00E5FF"
                strokeOpacity={isDarkSurface ? '0.16' : '0.28'}
                strokeWidth="1.25"
              />

              {/* Clockwise rotating outer signal bus */}
              <g className="pv-loader-spin">
                <circle
                  cx="72"
                  cy="72"
                  r="56"
                  stroke="#00E5FF"
                  strokeOpacity={isDarkSurface ? '0.68' : '0.82'}
                  strokeWidth="1.8"
                  strokeDasharray="24 14 9 14"
                  strokeLinecap="round"
                />
                <circle cx="72" cy="16" r="3.4" fill="#00E5FF" />
                <circle cx="120" cy="100" r="2.8" fill="#10B981" />
              </g>

              {/* Counter-clockwise inner trace bus */}
              <g className="pv-loader-spin-rev">
                <circle
                  cx="72"
                  cy="72"
                  r="41"
                  stroke="#10B981"
                  strokeOpacity={isDarkSurface ? '0.52' : '0.72'}
                  strokeWidth="1.5"
                  strokeDasharray="16 12"
                  strokeLinecap="round"
                />
                <circle cx="72" cy="31" r="2.5" fill="#00E5FF" />
              </g>

              {/* Microchip pins */}
              <g stroke="#00E5FF" strokeOpacity={isDarkSurface ? '0.55' : '0.75'} strokeWidth="1.5" strokeLinecap="round">
                <line x1="60" y1="45" x2="60" y2="51" />
                <line x1="72" y1="44" x2="72" y2="51" />
                <line x1="84" y1="45" x2="84" y2="51" />
                <line x1="60" y1="93" x2="60" y2="99" />
                <line x1="72" y1="93" x2="72" y2="100" />
                <line x1="84" y1="93" x2="84" y2="99" />
                <line x1="45" y1="60" x2="51" y2="60" />
                <line x1="44" y1="72" x2="51" y2="72" />
                <line x1="45" y1="84" x2="51" y2="84" />
                <line x1="93" y1="60" x2="99" y2="60" />
                <line x1="93" y1="72" x2="100" y2="72" />
                <line x1="93" y1="84" x2="99" y2="84" />
              </g>

              {/* Central IC die */}
              <rect
                x="52"
                y="52"
                width="40"
                height="40"
                rx="8"
                fill={isDarkSurface ? '#091224' : '#0F172A'}
                stroke={surgeActive ? '#10B981' : '#00E5FF'}
                strokeOpacity={surgeActive ? '0.95' : '0.75'}
                strokeWidth="1.6"
              />
              <text
                x="72"
                y="76"
                textAnchor="middle"
                fill="#67E8F9"
                fontFamily="ui-monospace, monospace"
                fontSize="14"
                fontWeight="700"
                letterSpacing="1.5"
              >
                PV
              </text>
              </svg>
            </span>
          </button>
        </div>

        {/* Live compact oscilloscope bars */}
        <div
          aria-hidden="true"
          className="flex h-5 items-end justify-center gap-1.5"
        >
          {WAVE_BARS.map((bar, idx) => (
            <span
              key={idx}
              className="pv-loader-wave block w-1 rounded-full transition-transform duration-150"
              style={{
                height: surgeActive ? '20px' : '16px',
                backgroundColor: bar.color,
                animationDelay: bar.delay,
              }}
            />
          ))}
        </div>

        {/* Explicit Loading label + animated ellipsis */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-center gap-1.5 text-lg font-semibold">
            <span>{isFa ? 'در حال بارگذاری' : 'Loading'}</span>
            <span
              dir="ltr"
              aria-hidden="true"
              className="inline-flex items-center gap-0.5 font-mono text-cyan-500 dark:text-cyan-400"
            >
              <span className="pv-loader-dot" style={{ animationDelay: '0ms' }}>.</span>
              <span className="pv-loader-dot" style={{ animationDelay: '180ms' }}>.</span>
              <span className="pv-loader-dot" style={{ animationDelay: '360ms' }}>.</span>
            </span>
          </div>

          {isFa && (
            <p
              dir="ltr"
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                isDarkSurface ? 'text-cyan-300/75' : 'text-cyan-700/80'
              }`}
            >
              Loading ...
            </p>
          )}
        </div>

        {/* Compositor-only progress bar + tabular readout */}
        <div className="flex w-64 sm:w-72 flex-col items-center gap-2">
          <div
            className={`h-1.5 w-full overflow-hidden rounded-full ${
              isDarkSurface ? 'bg-slate-800/90' : 'bg-slate-200'
            }`}
          >
            <div
              className="h-full w-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-transform duration-200 ease-out"
              style={{
                transformOrigin: isFa ? 'right center' : 'left center',
                transform: `scaleX(${clampedProgress / 100})`,
              }}
            />
          </div>

          <div className="flex w-full items-center justify-between gap-3 text-xs">
            <span
              className={`text-start leading-snug ${
                isDarkSurface ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {currentNote}
            </span>
            <span
              dir="ltr"
              className={`shrink-0 font-mono font-semibold tabular-nums ${
                isDarkSurface ? 'text-cyan-300' : 'text-cyan-700'
              }`}
            >
              {clampedProgress}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

interface SuspenseLoadingViewProps {
  label: string;
  theme: 'dark' | 'light';
}

/**
 * Lightweight inline Suspense fallback used when switching lazy routes after initial load.
 */
export const SuspenseLoadingView: React.FC<SuspenseLoadingViewProps> = ({
  label,
  theme,
}) => {
  const isDark = theme === 'dark';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex min-h-dvh w-full flex-col items-center justify-center gap-4 p-6 ${
        isDark ? 'bg-[#02040a] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      <div className="flex h-6 items-end gap-1.5" aria-hidden="true">
        {WAVE_BARS.slice(0, 5).map((bar, idx) => (
          <span
            key={idx}
            className="pv-loader-wave block w-1 rounded-full"
            style={{
              height: '18px',
              backgroundColor: bar.color,
              animationDelay: bar.delay,
            }}
          />
        ))}
      </div>
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
};
