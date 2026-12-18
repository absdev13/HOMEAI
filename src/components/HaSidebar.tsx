import {
  LayoutDashboard,
  DoorOpen,
  Sparkles,
  Zap,
  Cpu,
  Server,
  X,
} from 'lucide-react';

export type HaNavSection =
  | 'overview'
  | 'rooms'
  | 'automations'
  | 'energy'
  | 'devices'
  | 'hosting';

export interface HaServerStatus {
  mode: 'live' | 'demo';
  configured: boolean;
  connected: boolean;
  hostLabel: string;
  runtime: string;
}

interface HaSidebarProps {
  activeSection: HaNavSection;
  onSelect: (section: HaNavSection) => void;
  serverStatus: HaServerStatus;
  lightsOn: number;
  totalLights: number;
  liveWatts: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function HomeAssistantLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="28" height="28" rx="7" className="fill-sky-500" />
      <path
        d="M8.5 15.2L16 9L23.5 15.2V22.5C23.5 23.1 23 23.5 22.5 23.5H9.5C9 23.5 8.5 23.1 8.5 22.5V15.2Z"
        stroke="white"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M16 23.5V16M16 19.2L13 16.5M16 18L19 15.5"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

const NAV_ITEMS: Array<{
  id: HaNavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Übersicht', icon: LayoutDashboard },
  { id: 'rooms', label: 'Räume', icon: DoorOpen },
  { id: 'automations', label: 'Automationen', icon: Sparkles },
  { id: 'energy', label: 'Energie', icon: Zap },
  { id: 'devices', label: 'Geräte & Verlauf', icon: Cpu },
  { id: 'hosting', label: 'ZimaOS Hosting', icon: Server },
];

export function HaSidebar({
  activeSection,
  onSelect,
  serverStatus,
  lightsOn,
  totalLights,
  liveWatts,
  mobileOpen,
  onCloseMobile,
}: HaSidebarProps) {
  const handleSelect = (section: HaNavSection) => {
    onSelect(section);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="overflow-y-auto">
        <div className="flex items-center justify-between px-5 pt-5 pb-6">
          <div className="flex items-center gap-3 min-w-0">
            <HomeAssistantLogo className="w-8 h-8 shrink-0" />
            <span className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              Home Assistant
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Navigationsmenü schließen"
            className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Hauptnavigation" className="px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/8 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="px-5 py-5 border-t border-slate-200/80 dark:border-white/10 space-y-2.5 shrink-0">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            ZimaOS Container
          </p>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
            {serverStatus.connected ? 'Live verbunden' : 'Lokaler Demo-Modus'}
          </p>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
            {serverStatus.hostLabel}
          </p>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums pt-1 border-t border-slate-200/70 dark:border-white/8">
          {lightsOn}/{totalLights} Lichter <span aria-hidden="true">·</span> {liveWatts} W
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen lg:w-[252px] lg:shrink-0 bg-white/80 dark:bg-slate-950/75 backdrop-blur-xl border-r border-slate-200/80 dark:border-white/10">
        {navContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Home Assistant Navigation"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-white/10 shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
