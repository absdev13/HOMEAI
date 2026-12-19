import { useEffect, useRef, useState } from 'react';
import type { Mark58UiLook } from '../../types/mark58';
import { MARK58_ACCENTS } from '../../types/mark58';

export type ArcOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface ArcCoreCenterProps {
  state: ArcOrbState;
  look: Mark58UiLook;
  cpuPercent: number | null;
  memoryPercent: number | null;
  onPrimaryAction: () => void;
}

export function ArcCoreCenter({
  state,
  look,
  cpuPercent,
  memoryPercent,
  onPrimaryAction,
}: ArcCoreCenterProps) {
  const palette = MARK58_ACCENTS[look.accent];
  const containerRef = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [waveTick, setWaveTick] = useState(0);

  useEffect(() => {
    if (look.motion === 'still') return;
    if (state !== 'listening' && state !== 'speaking' && state !== 'thinking') {
      return;
    }
    const id = window.setInterval(() => {
      setWaveTick((t) => t + 1);
    }, 110);
    return () => window.clearInterval(id);
  }, [state, look.motion]);

  useEffect(() => {
    if (!look.parallax) {
      setOffset({ x: 0, y: 0 });
      return;
    }
    const onMove = (e: MouseEvent) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const dx = ((e.clientX - cx) / Math.max(1, cx)) * 7;
      const dy = ((e.clientY - cy) / Math.max(1, cy)) * 7;
      setOffset({ x: dx, y: dy });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [look.parallax]);

  const activeColor =
    state === 'listening'
      ? '#34d399'
      : state === 'speaking'
      ? '#fbbf24'
      : state === 'thinking'
      ? '#38bdf8'
      : palette.primary;

  const statusText =
    state === 'listening'
      ? 'HÖRT ZU'
      : state === 'thinking'
      ? 'ANALYSE'
      : state === 'speaking'
      ? 'SPRICHT'
      : 'BEREIT';

  const cpuVal = cpuPercent === null ? 0 : Math.max(0, Math.min(100, cpuPercent));
  const ramVal =
    memoryPercent === null ? 0 : Math.max(0, Math.min(100, memoryPercent));

  const cpuColor = cpuVal >= 85 ? '#f59e0b' : activeColor;
  const ramColor = ramVal >= 85 ? '#f59e0b' : '#818cf8';

  // Bearing ticks (36 around the outer circle)
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);

  // Arc math for inner CPU (left arc) & RAM (right arc)
  const arcRadius = 82;
  const semiLen = Math.PI * arcRadius * 0.72;
  const cpuDash = (cpuVal / 100) * semiLen;
  const ramDash = (ramVal / 100) * semiLen;

  // Dynamic waveform bars
  const barCount = 15;
  const bars = Array.from({ length: barCount }, (_, i) => {
    const centerWeight = 1 - Math.abs(i - (barCount - 1) / 2) / (barCount / 2);
    if (state === 'idle' || look.motion === 'still') {
      return 3 + centerWeight * 6;
    }
    const wave =
      Math.abs(Math.sin((waveTick + i * 0.85) * (state === 'thinking' ? 0.9 : 1.15)));
    return 4 + wave * (state === 'speaking' ? 20 : 15) * (0.45 + centerWeight * 0.75);
  });

  const spinSlow =
    look.motion === 'still'
      ? ''
      : look.motion === 'calm'
      ? 'animate-[spin_42s_linear_infinite]'
      : state === 'thinking'
      ? 'animate-[spin_6s_linear_infinite]'
      : 'animate-[spin_28s_linear_infinite]';

  const spinReverse =
    look.motion === 'still'
      ? ''
      : look.motion === 'calm'
      ? 'animate-[spin_36s_linear_infinite_reverse]'
      : 'animate-[spin_18s_linear_infinite_reverse]';

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <button
        ref={containerRef}
        type="button"
        onClick={onPrimaryAction}
        aria-label={
          state === 'listening'
            ? 'Mikrofon stoppen'
            : 'Spracheingabe starten'
        }
        className="relative w-[228px] h-[228px] sm:w-[258px] sm:h-[258px] flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer group"
        style={{
          transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
          transition: 'transform 120ms ease-out',
        }}
      >
        {/* Outer soft glow */}
        {look.glow && (
          <div
            className="absolute inset-4 rounded-full blur-2xl opacity-35 transition-colors duration-300"
            style={{ backgroundColor: activeColor }}
          />
        )}

        {/* Mode 1: Arc Core (Mark-LVIII default) */}
        {look.center === 'arc_core' && (
          <svg
            viewBox="0 0 260 260"
            className="relative z-10 w-full h-full"
            aria-hidden="true"
          >
            {/* Outer bearing scale */}
            <g className={spinSlow} style={{ transformOrigin: '130px 130px' }}>
              <circle
                cx="130"
                cy="130"
                r="118"
                fill="none"
                stroke={activeColor}
                strokeOpacity="0.28"
                strokeWidth="1"
              />
              {ticks.map((deg) => (
                <line
                  key={deg}
                  x1="130"
                  y1={deg % 30 === 0 ? 8 : 13}
                  x2="130"
                  y2="20"
                  stroke={activeColor}
                  strokeOpacity={deg % 30 === 0 ? 0.78 : 0.35}
                  strokeWidth={deg % 30 === 0 ? 1.8 : 1}
                  transform={`rotate(${deg} 130 130)`}
                />
              ))}
            </g>

            {/* Counter-rotating segmented ring */}
            <g className={spinReverse} style={{ transformOrigin: '130px 130px' }}>
              <circle
                cx="130"
                cy="130"
                r="100"
                fill="none"
                stroke={activeColor}
                strokeOpacity="0.45"
                strokeWidth="2.5"
                strokeDasharray="36 18 14 22 48 18"
              />
            </g>

            {/* CPU Arc (Left) */}
            <circle
              cx="130"
              cy="130"
              r={arcRadius}
              fill="none"
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="8"
              strokeDasharray={`${semiLen} 600`}
              transform="rotate(115 130 130)"
              strokeLinecap="round"
            />
            <circle
              cx="130"
              cy="130"
              r={arcRadius}
              fill="none"
              stroke={cpuColor}
              strokeWidth="8"
              strokeDasharray={`${cpuDash} 600`}
              transform="rotate(115 130 130)"
              strokeLinecap="round"
              className="transition-all duration-700"
            />

            {/* RAM Arc (Right) */}
            <circle
              cx="130"
              cy="130"
              r={arcRadius}
              fill="none"
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="8"
              strokeDasharray={`${semiLen} 600`}
              transform="rotate(-65 130 130)"
              strokeLinecap="round"
            />
            <circle
              cx="130"
              cy="130"
              r={arcRadius}
              fill="none"
              stroke={ramColor}
              strokeWidth="8"
              strokeDasharray={`${ramDash} 600`}
              transform="rotate(-65 130 130)"
              strokeLinecap="round"
              className="transition-all duration-700"
            />

            {/* Inner dark core */}
            <circle
              cx="130"
              cy="130"
              r="58"
              fill="rgba(2,6,23,0.78)"
              stroke={activeColor}
              strokeOpacity="0.65"
              strokeWidth="1.5"
            />

            {/* Radar sweep */}
            {look.motion !== 'still' && (
              <g className={spinSlow} style={{ transformOrigin: '130px 130px' }}>
                <path
                  d="M130 130 L130 74 A56 56 0 0 1 174 96 Z"
                  fill={activeColor}
                  fillOpacity="0.16"
                />
              </g>
            )}
          </svg>
        )}

        {/* Mode 2: Reactor */}
        {look.center === 'reactor' && (
          <svg
            viewBox="0 0 260 260"
            className="relative z-10 w-full h-full"
            aria-hidden="true"
          >
            <circle
              cx="130"
              cy="130"
              r="112"
              fill="rgba(2,6,23,0.72)"
              stroke={activeColor}
              strokeOpacity="0.55"
              strokeWidth="3"
            />
            <g className={spinSlow} style={{ transformOrigin: '130px 130px' }}>
              {Array.from({ length: 10 }, (_, i) => (
                <rect
                  key={i}
                  x="121"
                  y="24"
                  width="18"
                  height="26"
                  rx="2"
                  fill={activeColor}
                  fillOpacity="0.72"
                  transform={`rotate(${i * 36} 130 130)`}
                />
              ))}
            </g>
            <circle
              cx="130"
              cy="130"
              r="72"
              fill="none"
              stroke={activeColor}
              strokeWidth="2.5"
              strokeOpacity="0.6"
            />
            <circle
              cx="130"
              cy="130"
              r="52"
              fill="rgba(2,6,23,0.88)"
              stroke="#e0f2fe"
              strokeWidth="2"
            />
          </svg>
        )}

        {/* Mode 3: Minimal Orb */}
        {look.center === 'orb' && (
          <div className="relative z-10 w-44 h-44 rounded-full flex items-center justify-center bg-slate-950/65 border-2 transition-all duration-300" style={{ borderColor: activeColor }}>
            <div
              className="w-32 h-32 rounded-full opacity-90 transition-all duration-300 group-hover:scale-105"
              style={{
                background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${activeColor} 45%, rgba(15,23,42,0.92) 95%)`,
              }}
            />
          </div>
        )}

        {/* Center voice line & label overlay */}
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
          <div className="flex items-center justify-center gap-[3px] h-7">
            {bars.map((h, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full transition-all duration-100"
                style={{
                  height: `${Math.round(h)}px`,
                  backgroundColor: look.center === 'orb' ? '#0f172a' : activeColor,
                  opacity: look.center === 'orb' ? 0.72 : 0.95,
                }}
              />
            ))}
          </div>
          <span
            className={`mt-1 text-[10px] font-mono tracking-[0.22em] font-semibold ${
              look.center === 'orb' ? 'text-slate-950' : 'text-white'
            }`}
          >
            {statusText}
          </span>
        </div>
      </button>

      <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
        <span style={{ color: cpuColor }}>
          CPU {cpuPercent === null ? '—' : `${Math.round(cpuVal)}%`}
        </span>
        <span className="text-slate-500/60">·</span>
        <span style={{ color: ramColor }}>
          RAM {memoryPercent === null ? '—' : `${Math.round(ramVal)}%`}
        </span>
      </div>
      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
        Klick auf Core: {state === 'listening' ? 'Stoppen' : 'Sprechen'}
      </span>
    </div>
  );
}
