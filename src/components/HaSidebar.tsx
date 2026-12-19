import {
  CloudSun,
  Wind,
  MapPin,
  Server,
  Sparkles,
  Settings,
  MousePointerClick,
  X,
} from 'lucide-react';

export type HaNavSection =
  | 'weather'
  | 'air'
  | 'locations'
  | 'jarvis'
  | 'workspace'
  | 'hosting'
  | 'settings';

export interface HaServerStatus {
  mode: 'live' | 'standalone' | 'demo';
  configured: boolean;
  connected: boolean;
  hostLabel: string;
  runtime: string;
}

interface HaSidebarProps {
  activeSection: HaNavSection;
  onSelect: (section: HaNavSection) => void;
  serverStatus: HaServerStatus;
  activeCityName: string;
  currentTemp: number | null;
  currentCondition: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function HomeAiLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="28" height="28" rx="7" className="fill-sky-500" />
      <circle cx="13.5" cy="13.5" r="4" className="fill-amber-300" />
      <path
        d="M11 22.5H21.2C23 22.5 24.5 21.1 24.5 19.3C24.5 17.7 23.3 16.4 21.8 16.2C21.2 13.8 19 12 16.4 12C13.8 12 11.6 13.8 11 16.3C9.3 16.5 8 17.9 8 19.6C8 21.2 9.3 22.5 11 22.5Z"
        fill="white"
      />
    </svg>
  );
}

const NAV_ITEMS: Array<{
  id: HaNavSection;
  label: string;
  icon: typeof CloudSun;
}> = [
  { id: 'weather', label: 'Wetter', icon: CloudSun },
  { id: 'air', label: 'Luft & Umwelt', icon: Wind },
  { id: 'locations', label: 'Orte', icon: MapPin },
  { id: 'jarvis', label: 'JARVIS', icon: Sparkles },
  { id: 'workspace', label: 'Desktop-Agent', icon: MousePointerClick },
  { id: 'hosting', label: 'ZimaOS Hosting', icon: Server },
  { id: 'settings', label: 'Einstellungen', icon: Settings },
];

export function HaSidebar({
  activeSection,
  onSelect,
  serverStatus,
  activeCityName,
  currentTemp,
  currentCondition,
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
            <HomeAiLogo className="w-8 h-8 shrink-0" />
            <span className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              HOMEAI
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
                data-jarvis-target={`nav-${item.id}`}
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
            {activeCityName}
          </p>
          <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
            {currentTemp !== null ? `${Math.round(currentTemp)} °C` : '— °C'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {currentCondition}
          </p>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/70 dark:border-white/8 truncate">
          {serverStatus.connected ? 'HA Sensoren live' : 'Open-Meteo Live'}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen lg:w-[248px] lg:shrink-0 bg-white/80 dark:bg-slate-950/75 backdrop-blur-xl border-r border-slate-200/80 dark:border-white/10">
        {navContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="HOMEAI Navigation"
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
