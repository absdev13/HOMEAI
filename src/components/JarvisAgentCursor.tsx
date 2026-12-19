import type { AgentCursorState } from '../types/agentCursor';

interface JarvisAgentCursorProps {
  cursor: AgentCursorState;
  accentColor: string;
  showTrail: boolean;
}

export function JarvisAgentCursor({
  cursor,
  accentColor,
  showTrail,
}: JarvisAgentCursorProps) {
  if (!cursor.visible) return null;

  return (
    <div
      className="fixed inset-0 z-[120] pointer-events-none overflow-hidden"
      aria-hidden="true"
      data-testid="jarvis-agent-cursor-layer"
    >
      <div
        className="absolute top-0 left-0 will-change-transform"
        style={{
          transform: `translate3d(${Math.round(cursor.x)}px, ${Math.round(cursor.y)}px, 0)`,
          transition: `transform ${cursor.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
      >
        {/* Ambient halo / trail */}
        {showTrail && (
          <div
            className="absolute -left-5 -top-5 w-10 h-10 rounded-full opacity-35 blur-md transition-opacity duration-200"
            style={{ backgroundColor: accentColor }}
          />
        )}

        {/* Click ripple */}
        {cursor.clicking && (
          <span
            className="absolute -left-4 -top-4 w-8 h-8 rounded-full border-2 animate-ping"
            style={{ borderColor: accentColor }}
          />
        )}

        {/* Glowing SVG pointer */}
        <svg
          width="28"
          height="28"
          viewBox="0 0 28 28"
          fill="none"
          className={`relative drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform duration-150 ${
            cursor.clicking ? 'scale-90' : 'scale-100'
          }`}
        >
          <path
            d="M4 3.5L22.5 13.2L14.2 15.8L10.9 24L4 3.5Z"
            fill={accentColor}
            stroke="#020617"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="9.2" cy="10.2" r="1.4" fill="white" fillOpacity="0.9" />
        </svg>

        {/* Floating status badge */}
        <div
          className="absolute left-5 top-5 flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-mono font-semibold whitespace-nowrap bg-slate-950/92 text-white border shadow-xl backdrop-blur-md"
          style={{ borderColor: accentColor }}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              cursor.typing || cursor.clicking ? 'animate-pulse' : ''
            }`}
            style={{ backgroundColor: accentColor }}
          />
          <span style={{ color: accentColor }}>JARVIS</span>
          {cursor.label && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-slate-100 font-normal max-w-[200px] truncate">
                {cursor.label}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
