import type { Mark58UiLook } from '../../types/mark58';
import { MARK58_ACCENTS } from '../../types/mark58';

interface Mark58BackdropProps {
  look: Mark58UiLook;
}

export function Mark58Backdrop({ look }: Mark58BackdropProps) {
  const palette = MARK58_ACCENTS[look.accent];

  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none rounded-2xl"
      aria-hidden="true"
    >
      {/* Pattern layer */}
      {look.background === 'grid' && (
        <div
          className="absolute inset-0 opacity-30 dark:opacity-40"
          style={{
            backgroundImage: `linear-gradient(${palette.soft} 1px, transparent 1px), linear-gradient(90deg, ${palette.soft} 1px, transparent 1px)`,
            backgroundSize: '36px 36px',
          }}
        />
      )}

      {look.background === 'hex' && (
        <svg className="absolute inset-0 w-full h-full opacity-20 dark:opacity-30">
          <defs>
            <pattern
              id="mark58-hex-pattern"
              width="56"
              height="48"
              patternUnits="userSpaceOnUse"
              patternTransform="scale(1)"
            >
              <path
                d="M28 0 L56 14 L56 34 L28 48 L0 34 L0 14 Z"
                fill="none"
                stroke={palette.primary}
                strokeWidth="0.7"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#mark58-hex-pattern)" />
        </svg>
      )}

      {look.background === 'stars' && (
        <svg className="absolute inset-0 w-full h-full opacity-55">
          <circle cx="12%" cy="18%" r="1.2" fill={palette.primary} />
          <circle cx="24%" cy="62%" r="1" fill="#e2e8f0" />
          <circle cx="38%" cy="22%" r="1.5" fill={palette.primary} />
          <circle cx="64%" cy="14%" r="1.1" fill="#e2e8f0" />
          <circle cx="78%" cy="32%" r="1.4" fill={palette.primary} />
          <circle cx="88%" cy="68%" r="1" fill="#e2e8f0" />
          <circle cx="18%" cy="84%" r="1.3" fill={palette.primary} />
          <circle cx="71%" cy="81%" r="1.2" fill="#e2e8f0" />
          <circle cx="52%" cy="89%" r="1" fill={palette.primary} />
          <circle cx="91%" cy="19%" r="1.2" fill="#e2e8f0" />
          <circle cx="9%" cy="44%" r="1" fill="#e2e8f0" />
          <circle cx="46%" cy="37%" r="0.9" fill={palette.primary} />
        </svg>
      )}

      {/* Radial guide circles */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className="w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] rounded-full border"
          style={{ borderColor: palette.soft }}
        />
        <div
          className="absolute w-[220px] h-[220px] sm:w-[300px] sm:h-[300px] rounded-full border border-dashed"
          style={{ borderColor: palette.soft }}
        />
      </div>

      {/* Subtle core glow */}
      {look.glow && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${palette.glow} 0%, transparent 56%)`,
            opacity: 0.24,
          }}
        />
      )}

      {/* Connecting HUD guide lines */}
      <svg
        className="hidden lg:block absolute inset-0 w-full h-full opacity-35"
        viewBox="0 0 1200 520"
        preserveAspectRatio="none"
      >
        <line x1="255" y1="120" x2="480" y2="220" stroke={palette.primary} strokeWidth="0.9" />
        <line x1="255" y1="320" x2="480" y2="255" stroke={palette.primary} strokeWidth="0.9" />
        <line x1="945" y1="120" x2="720" y2="220" stroke={palette.primary} strokeWidth="0.9" />
        <line x1="945" y1="320" x2="720" y2="255" stroke={palette.primary} strokeWidth="0.9" />
      </svg>

      {/* Optional subtle CRT scanlines */}
      {look.scanlines && (
        <div
          className="absolute inset-0 opacity-[0.06] dark:opacity-[0.1]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.28) 3px)',
          }}
        />
      )}
    </div>
  );
}
