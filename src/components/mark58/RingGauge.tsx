interface RingGaugeProps {
  label: string;
  percent: number | null;
  sublabel?: string;
  accentColor: string;
  size?: number;
}

export function RingGauge({
  label,
  percent,
  sublabel,
  accentColor,
  size = 76,
}: RingGaugeProps) {
  const safePercent =
    percent === null || !Number.isFinite(percent)
      ? 0
      : Math.max(0, Math.min(100, percent));
  const strokeWidth = 6;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safePercent / 100);
  // Matches Mark-LVIII behavior: turns amber at >= 85%
  const strokeColor =
    percent === null
      ? 'rgba(148,163,184,0.35)'
      : safePercent >= 85
      ? '#f59e0b'
      : accentColor;

  return (
    <div className="flex flex-col items-center gap-1.5 min-w-0">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white leading-none">
            {percent === null ? '—' : `${Math.round(safePercent)}%`}
          </span>
        </div>
      </div>
      <span className="text-[10px] font-mono uppercase tracking-widest text-slate-600 dark:text-slate-300 truncate max-w-full">
        {label}
      </span>
      {sublabel && (
        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-full -mt-1">
          {sublabel}
        </span>
      )}
    </div>
  );
}
