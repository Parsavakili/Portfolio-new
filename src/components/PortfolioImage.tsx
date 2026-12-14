import React, { useState, useEffect, useId } from 'react';
import { Expand } from 'lucide-react';
import type { BlueprintKind, ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';

interface PortfolioImageProps {
  asset: ImageAsset;
  aspectClass?: string;
  className?: string;
  imgClassName?: string;
  onOpenLightbox?: () => void;
  showSlotHint?: boolean;
  hideExpandHint?: boolean;
  compact?: boolean;
  priority?: boolean;
}

function BlueprintSvg({ kind }: { kind: BlueprintKind }) {
  const uid = useId().replace(/:/g, '');
  const gridProfileId = `bp-grid-profile-${uid}`;
  const glowProfileId = `bp-glow-profile-${uid}`;
  const gridKindId = `bp-grid-${kind}-${uid}`;

  switch (kind) {
    case 'profile':
      return (
        <svg viewBox="0 0 400 480" className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern id={gridProfileId} width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.09"
                strokeWidth="1"
              />
            </pattern>
            <radialGradient id={glowProfileId} cx="50%" cy="38%" r="55%">
              <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.22" />
              <stop offset="65%" stopColor="#10B981" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#0A0E17" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="400" height="480" fill={`url(#${gridProfileId})`} />
          <rect width="400" height="480" fill={`url(#${glowProfileId})`} />
          {/* Subtle corner registration marks */}
          <path d="M24 44 V24 H44 M356 24 H376 V44 M24 436 V456 H44 M356 456 H376 V436" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Circuit trace accents */}
          <path d="M40 120 H92 L114 142 H148" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.32" strokeWidth="1.2" />
          <circle cx="40" cy="120" r="3" fill="var(--accent-primary)" fillOpacity="0.55" />
          <path d="M360 156 H308 L286 178 H258" fill="none" stroke="#10B981" strokeOpacity="0.35" strokeWidth="1.2" />
          <circle cx="360" cy="156" r="3" fill="#10B981" fillOpacity="0.6" />
          {/* Geometric portrait silhouette */}
          <circle cx="200" cy="186" r="56" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="200" cy="186" r="46" fill="var(--accent-primary)" fillOpacity="0.07" />
          <text
            x="200"
            y="197"
            textAnchor="middle"
            className="fill-cyan-400 dark:fill-cyan-500"
            style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '28px', fontWeight: 600 }}
          >
            PV
          </text>
          <path
            d="M108 354 C112 290, 152 262, 200 262 C248 262, 288 290, 292 354"
            fill="none"
            stroke="var(--accent-primary)"
            strokeOpacity="0.38"
            strokeWidth="1.5"
          />
          <path
            d="M126 354 C132 302, 162 280, 200 280 C238 280, 268 302, 274 354"
            fill="#10B981"
            fillOpacity="0.05"
          />
        </svg>
      );

    case 'pcb':
    case 'prototype':
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern id={gridKindId} width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="480" height="300" fill={`url(#${gridKindId})`} />
          {/* PCB Outline */}
          <rect x="64" y="54" width="352" height="192" rx="10" fill="#10B981" fillOpacity="0.05" stroke="#10B981" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* USB Connector left */}
          <rect x="34" y="114" width="38" height="72" rx="3" fill="var(--accent-primary)" fillOpacity="0.1" stroke="var(--accent-primary)" strokeOpacity="0.6" strokeWidth="1.5" />
          {/* STM32 LQFP-48 IC */}
          <rect x="196" y="106" width="88" height="88" rx="4" fill="#0A0E17" fillOpacity="0.55" stroke="var(--accent-primary)" strokeOpacity="0.7" strokeWidth="1.5" />
          <circle cx="208" cy="118" r="3" fill="var(--accent-primary)" />
          <text x="240" y="148" textAnchor="middle" fill="var(--accent-primary)" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '11px', fontWeight: 600 }}>
            STM32F103
          </text>
          <text x="240" y="164" textAnchor="middle" fill="#10B981" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '9px' }}>
            DUAL-CAN PHY
          </text>
          {/* Differential CAN traces */}
          <path d="M284 134 H324 L344 114 H396" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.7" strokeWidth="1.5" />
          <path d="M284 146 H328 L348 126 H396" fill="none" stroke="#10B981" strokeOpacity="0.7" strokeWidth="1.5" />
          <path d="M284 166 H328 L348 186 H396" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.5" strokeWidth="1.5" />
          <path d="M72 138 H134 L154 128 H196" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.55" strokeWidth="1.5" />
          <path d="M72 162 H134 L154 172 H196" fill="none" stroke="#10B981" strokeOpacity="0.55" strokeWidth="1.5" />
          {/* TVS & 1206 Termination */}
          <rect x="342" y="140" width="28" height="14" rx="2" fill="#10B981" fillOpacity="0.2" stroke="#10B981" strokeWidth="1.2" />
          <text x="356" y="150" textAnchor="middle" fill="#10B981" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '7px' }}>
            120Ω
          </text>
          {/* CAN terminal pads */}
          {[114, 126, 174, 186].map((cy) => (
            <circle key={cy} cx="396" cy={cy} r="4.5" fill="#0A0E17" stroke="var(--accent-primary)" strokeWidth="1.5" />
          ))}
        </svg>
      );

    case 'cluster':
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full" aria-hidden="true">
          <rect x="38" y="48" width="404" height="204" rx="22" fill="var(--accent-primary)" fillOpacity="0.03" stroke="var(--accent-primary)" strokeOpacity="0.35" strokeWidth="1.5" />
          {/* Left Speedometer Dial */}
          <circle cx="148" cy="150" r="64" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.22" strokeWidth="6" />
          <path d="M102 194 A64 64 0 1 1 206 176" fill="none" stroke="var(--accent-primary)" strokeWidth="4" strokeLinecap="round" />
          <text x="148" y="154" textAnchor="middle" fill="var(--accent-primary)" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '24px', fontWeight: 600 }}>
            118
          </text>
          <text x="148" y="172" textAnchor="middle" fill="#94A3B8" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '9px' }}>
            KM/H
          </text>
          {/* Right Tachometer Dial */}
          <circle cx="332" cy="150" r="64" fill="none" stroke="#10B981" strokeOpacity="0.22" strokeWidth="6" />
          <path d="M286 194 A64 64 0 1 1 384 120" fill="none" stroke="#10B981" strokeWidth="4" strokeLinecap="round" />
          <text x="332" y="154" textAnchor="middle" fill="#10B981" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '24px', fontWeight: 600 }}>
            3.2
          </text>
          <text x="332" y="172" textAnchor="middle" fill="#94A3B8" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '9px' }}>
            RPM x1000
          </text>
          {/* Center CAN telemetry panel */}
          <rect x="218" y="106" width="44" height="88" rx="6" fill="var(--accent-primary)" fillOpacity="0.06" stroke="var(--accent-primary)" strokeOpacity="0.3" />
          <text x="240" y="142" textAnchor="middle" fill="#E2E8F0" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '11px' }}>
            CAN
          </text>
          <text x="240" y="160" textAnchor="middle" fill="#10B981" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '9px' }}>
            500k
          </text>
        </svg>
      );

    case 'voice':
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full" aria-hidden="true">
          <rect x="70" y="48" width="340" height="204" rx="12" fill="var(--accent-primary)" fillOpacity="0.03" stroke="var(--accent-primary)" strokeOpacity="0.3" strokeWidth="1.5" />
          {/* Window header dots */}
          <circle cx="92" cy="68" r="3.5" fill="#64748B" />
          <circle cx="106" cy="68" r="3.5" fill="#64748B" />
          <circle cx="120" cy="68" r="3.5" fill="#64748B" />
          <line x1="70" y1="84" x2="410" y2="84" stroke="var(--accent-primary)" strokeOpacity="0.18" />
          {/* Audio Waveform Bars */}
          {[28, 52, 34, 78, 96, 62, 112, 74, 48, 86, 54, 30].map((h, i) => (
            <rect
              key={i}
              x={132 + i * 18}
              y={166 - h / 2}
              width="8"
              height={h}
              rx="4"
              fill={i % 2 === 0 ? 'var(--accent-primary)' : '#10B981'}
              fillOpacity={0.35 + (h / 160) * 0.55}
            />
          ))}
          <text x="240" y="234" textAnchor="middle" fill="#94A3B8" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '10px' }}>
            WAKE WORD: &quot;MAGMA&quot; · 100% OFFLINE
          </text>
        </svg>
      );

    case 'robot':
    case 'festival':
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full" aria-hidden="true">
          {/* Closed-loop PID track curve */}
          <path
            d="M42 232 C118 232, 118 82, 206 82 C294 82, 286 214, 366 214 C412 214, 434 156, 444 120"
            fill="none"
            stroke="var(--accent-primary)"
            strokeOpacity="0.55"
            strokeWidth="3"
            strokeDasharray="6 6"
          />
          {/* Robot chassis */}
          <g transform="translate(182, 102)">
            <rect x="0" y="0" width="94" height="62" rx="10" fill="#10B981" fillOpacity="0.08" stroke="#10B981" strokeWidth="1.5" />
            <rect x="-12" y="10" width="12" height="42" rx="3" fill="var(--accent-primary)" fillOpacity="0.35" />
            <rect x="94" y="10" width="12" height="42" rx="3" fill="var(--accent-primary)" fillOpacity="0.35" />
            {/* Ultrasonic cone */}
            <path d="M47 0 L24 -34 M47 0 L70 -34" stroke="var(--accent-primary)" strokeOpacity="0.4" strokeWidth="1.2" />
            <path d="M28 -26 Q47 -40 66 -26" fill="none" stroke="var(--accent-primary)" strokeOpacity="0.55" strokeWidth="1.2" />
            <text x="47" y="36" textAnchor="middle" fill="#10B981" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '11px', fontWeight: 600 }}>
              PID CTRL
            </text>
          </g>
        </svg>
      );

    case 'vision':
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full" aria-hidden="true">
          {/* Bounding box corners */}
          <path d="M168 96 V66 H198 M282 66 H312 V96 M168 204 V234 H198 M282 234 H312 V204" fill="none" stroke="var(--accent-primary)" strokeWidth="2.5" />
          {/* Facial landmark mesh */}
          <ellipse cx="240" cy="146" rx="46" ry="58" fill="var(--accent-primary)" fillOpacity="0.06" stroke="#10B981" strokeOpacity="0.6" strokeWidth="1.3" strokeDasharray="4 3" />
          <circle cx="222" cy="134" r="3" fill="var(--accent-primary)" />
          <circle cx="258" cy="134" r="3" fill="var(--accent-primary)" />
          <circle cx="240" cy="152" r="3" fill="#10B981" />
          <path d="M224 172 Q240 184 256 172" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" />
          <line x1="156" y1="146" x2="324" y2="146" stroke="#10B981" strokeOpacity="0.35" strokeWidth="1" />
          <text x="240" y="264" textAnchor="middle" fill="#94A3B8" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '10px' }}>
            OPENCV · SHARPNESS GATE · LIVE ENCODING
          </text>
        </svg>
      );

    case 'audio':
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full" aria-hidden="true">
          {/* Dual capsule stereo enclosure */}
          <rect x="116" y="74" width="248" height="148" rx="14" fill="#10B981" fillOpacity="0.05" stroke="#10B981" strokeOpacity="0.5" strokeWidth="1.5" />
          <circle cx="182" cy="148" r="34" fill="var(--accent-primary)" fillOpacity="0.08" stroke="var(--accent-primary)" strokeWidth="1.5" />
          <circle cx="298" cy="148" r="34" fill="var(--accent-primary)" fillOpacity="0.08" stroke="var(--accent-primary)" strokeWidth="1.5" />
          <text x="182" y="152" textAnchor="middle" fill="var(--accent-primary)" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 600 }}>
            L-MIC
          </text>
          <text x="298" y="152" textAnchor="middle" fill="var(--accent-primary)" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 600 }}>
            R-MIC
          </text>
          {/* Replaceable 3.5mm AUX port */}
          <rect x="224" y="222" width="32" height="18" rx="3" fill="#10B981" fillOpacity="0.25" stroke="#10B981" strokeWidth="1.2" />
          <text x="240" y="262" textAnchor="middle" fill="#94A3B8" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '10px' }}>
            3.5MM MODULAR AUX · 50+ UNITS
          </text>
        </svg>
      );

    case 'workshop-altium':
    case 'workshop-circuits':
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full" aria-hidden="true">
          <rect x="52" y="42" width="376" height="216" rx="10" fill="var(--accent-primary)" fillOpacity="0.03" stroke="var(--accent-primary)" strokeOpacity="0.3" strokeWidth="1.3" />
          {kind === 'workshop-altium' ? (
            <>
              <path d="M98 118 H172 L198 144 H284 L310 118 H382" fill="none" stroke="var(--accent-primary)" strokeWidth="2" />
              <path d="M98 182 H172 L198 156 H284 L310 182 H382" fill="none" stroke="#10B981" strokeWidth="2" />
              {[98, 382].map((cx) => (
                <React.Fragment key={cx}>
                  <circle cx={cx} cy="118" r="5" fill="var(--accent-primary)" />
                  <circle cx={cx} cy="182" r="5" fill="#10B981" />
                </React.Fragment>
              ))}
              <text x="240" y="92" textAnchor="middle" fill="var(--accent-primary)" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 600 }}>
                ALTIUM DESIGNER WORKSHOP
              </text>
              <text x="240" y="224" textAnchor="middle" fill="#94A3B8" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '10px' }}>
                IUST EE SCIENTIFIC ASSOCIATION · 3 SESSIONS
              </text>
            </>
          ) : (
            <>
              {/* Resistor + Capacitor schematic symbol */}
              <path d="M90 150 H148 L158 134 L172 166 L186 134 L200 166 L210 150 H270" fill="none" stroke="var(--accent-primary)" strokeWidth="2" />
              <line x1="270" y1="126" x2="270" y2="174" stroke="#10B981" strokeWidth="2.5" />
              <line x1="286" y1="126" x2="286" y2="174" stroke="#10B981" strokeWidth="2.5" />
              <path d="M286 150 H390" fill="none" stroke="var(--accent-primary)" strokeWidth="2" />
              <text x="240" y="92" textAnchor="middle" fill="#10B981" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 600 }}>
                ELECTRICAL CIRCUITS I REVIEW
              </text>
              <text x="240" y="224" textAnchor="middle" fill="#94A3B8" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '10px' }}>
                OPEN-ACCESS WORKSHOP · LECTURE NOTES &amp; VIDEO
              </text>
            </>
          )}
        </svg>
      );

    case 'logo':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full" aria-hidden="true">
          <rect x="8" y="8" width="104" height="104" rx="16" fill="var(--accent-primary)" fillOpacity="0.07" stroke="var(--accent-primary)" strokeOpacity="0.35" strokeWidth="1.5" />
          <text x="60" y="57" textAnchor="middle" fill="var(--accent-primary)" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '15px', fontWeight: 600 }}>
            CROUSE
          </text>
          <text x="60" y="76" textAnchor="middle" fill="#10B981" style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '9px' }}>
            P.J.S. CO.
          </text>
        </svg>
      );

    case 'certificate':
    default:
      return (
        <svg viewBox="0 0 480 320" className="w-full h-full" aria-hidden="true">
          <rect x="34" y="34" width="412" height="252" rx="10" fill="var(--accent-primary)" fillOpacity="0.03" stroke="var(--accent-primary)" strokeOpacity="0.35" strokeWidth="1.5" />
          <rect x="48" y="48" width="384" height="224" rx="6" fill="none" stroke="#10B981" strokeOpacity="0.25" strokeDasharray="4 4" />
          <line x1="120" y1="118" x2="360" y2="118" stroke="var(--accent-primary)" strokeOpacity="0.45" strokeWidth="2" />
          <line x1="150" y1="146" x2="330" y2="146" stroke="#94A3B8" strokeOpacity="0.35" strokeWidth="1.5" />
          <line x1="176" y1="170" x2="304" y2="170" stroke="#94A3B8" strokeOpacity="0.25" strokeWidth="1.5" />
          <circle cx="240" cy="222" r="22" fill="#10B981" fillOpacity="0.14" stroke="#10B981" strokeWidth="1.5" />
          <path d="M231 222 L237 228 L250 215" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export const PortfolioImage: React.FC<PortfolioImageProps> = ({
  asset,
  aspectClass = 'aspect-[16/10]',
  className = '',
  imgClassName = '',
  onOpenLightbox,
  showSlotHint = true,
  hideExpandHint = false,
  compact = false,
  priority = false,
}) => {
  const { t } = usePortfolioI18n();
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [asset.src]);

  const interactive = Boolean(onOpenLightbox);
  const isVideo = asset.mediaType === 'video';

  const fitClass = asset.fit === 'contain' ? 'object-contain p-2' : 'object-cover';
  const containerBgClass =
    !hasError && asset.bgClass
      ? asset.bgClass
      : 'bg-slate-100 dark:bg-[#0D1321]';

  if (isVideo) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`group relative w-full overflow-hidden ${containerBgClass} ${aspectClass} ${className}`}
      >
        {!hasError ? (
          <video
            key={asset.src}
            poster={asset.poster}
            controls
            playsInline
            preload="none"
            aria-label={asset.alt}
            onError={() => setHasError(true)}
            className={`h-full w-full object-contain bg-[#060911] ${imgClassName}`}
          >
            <source src={asset.src} type="video/mp4" />
          </video>
        ) : (
          <div className="relative h-full w-full text-slate-500 dark:text-slate-400">
            <BlueprintSvg kind={asset.blueprint} />
          </div>
        )}

        {interactive && (
          <button
            type="button"
            onClick={onOpenLightbox}
            aria-label={t.lightbox.openFullscreenAlt(asset.alt)}
            className="absolute top-3 right-3 z-20 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-100 transition-colors hover:border-cyan-500 hover:text-cyan-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <Expand className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }

  const innerContent = (
    <div
      className={`group relative w-full overflow-hidden ${containerBgClass} ${aspectClass} ${className}`}
    >
      {!hasError ? (
        <img
          src={asset.src}
          alt={asset.alt}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`h-full w-full ${fitClass} transition-transform duration-300 ease-out group-hover:scale-[1.03] ${imgClassName}`}
        />
      ) : (
        <div className="relative h-full w-full text-slate-500 dark:text-slate-400">
          <BlueprintSvg kind={asset.blueprint} />
          {showSlotHint && !compact && (asset.label || asset.caption) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent px-3.5 py-2.5">
              <p className="truncate font-mono text-[11px] tracking-tight text-slate-200/90">
                {asset.label || asset.caption}
              </p>
            </div>
          )}
        </div>
      )}

      {interactive && !hideExpandHint && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-slate-950/75 text-slate-100 opacity-85 transition-opacity duration-200 sm:top-3 sm:right-3 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100"
        >
          <Expand className="h-4 w-4" />
        </span>
      )}
    </div>
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onOpenLightbox}
        aria-label={t.lightbox.inspectAlt(asset.alt)}
        className="block w-full cursor-zoom-in text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0A0E17]"
      >
        {innerContent}
      </button>
    );
  }

  return innerContent;
};
