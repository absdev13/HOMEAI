import { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Palette,
  Brain,
  Bell,
  Cpu,
  Volume2,
  Play,
} from 'lucide-react';
import { EDGE_TTS_VOICES } from '../../utils/edgeTts';
import type {
  Mark58AccentId,
  Mark58BackgroundMode,
  Mark58CenterMode,
  Mark58MotionMode,
  Mark58UiLook,
  MemoryFact,
  ReminderItem,
  SystemMetricsPayload,
} from '../../types/mark58';
import { MARK58_ACCENTS } from '../../types/mark58';
import { RingGauge } from './RingGauge';

export type Mark58DrawerId = 'look' | 'memory' | 'reminders' | 'system' | 'voice' | null;

export interface Mark58TtsSettings {
  enabled: boolean;
  voice: string;
  ratePercent: number;
}

interface Mark58DrawersProps {
  openDrawer: Mark58DrawerId;
  onClose: () => void;
  look: Mark58UiLook;
  onChangeLook: (patch: Partial<Mark58UiLook>) => void;
  memories: MemoryFact[];
  onAddMemory: (text: string) => void;
  onRemoveMemory: (id: string) => void;
  reminders: ReminderItem[];
  onAddReminder: (title: string, time: string) => void;
  onToggleReminder: (id: string) => void;
  onRemoveReminder: (id: string) => void;
  systemMetrics: SystemMetricsPayload | null;
  ttsSettings: Mark58TtsSettings;
  onChangeTtsSettings: (patch: Partial<Mark58TtsSettings>) => void;
  onTestVoice: (voiceId: string) => void;
  isTestingVoice: boolean;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function Mark58Drawers({
  openDrawer,
  onClose,
  look,
  onChangeLook,
  memories,
  onAddMemory,
  onRemoveMemory,
  reminders,
  onAddReminder,
  onToggleReminder,
  onRemoveReminder,
  systemMetrics,
  ttsSettings,
  onChangeTtsSettings,
  onTestVoice,
  isTestingVoice,
}: Mark58DrawersProps) {
  const [newFact, setNewFact] = useState('');
  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [newReminderTime, setNewReminderTime] = useState('');

  if (!openDrawer) return null;

  const palette = MARK58_ACCENTS[look.accent];

  const meta =
    openDrawer === 'look'
      ? { title: 'LOOK — Erscheinungsbild', icon: Palette }
      : openDrawer === 'memory'
      ? { title: 'MEMORY — Gespeicherte Fakten', icon: Brain }
      : openDrawer === 'reminders'
      ? { title: 'REMINDERS — Erinnerungen', icon: Bell }
      : openDrawer === 'voice'
      ? { title: 'VOICE — Edge TTS Stimmen', icon: Volume2 }
      : { title: 'SYSTEM — Server-Telemetrie', icon: Cpu };

  const HeaderIcon = meta.icon;

  return (
    <div
      className="relative rounded-2xl bg-white/92 dark:bg-slate-950/88 backdrop-blur-2xl border p-5 shadow-2xl overflow-hidden"
      style={{ borderColor: palette.border }}
      role="dialog"
      aria-label={meta.title}
    >
      {/* Lit top edge */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px]"
        style={{
          background: `linear-gradient(90deg, transparent, ${palette.primary}, transparent)`,
        }}
      />
      {/* Corner brackets */}
      <span
        aria-hidden="true"
        className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 pointer-events-none"
        style={{ borderColor: palette.primary }}
      />
      <span
        aria-hidden="true"
        className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 pointer-events-none"
        style={{ borderColor: palette.primary }}
      />
      <span
        aria-hidden="true"
        className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 pointer-events-none"
        style={{ borderColor: palette.primary }}
      />
      <span
        aria-hidden="true"
        className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 pointer-events-none"
        style={{ borderColor: palette.primary }}
      />

      {/* Drawer header */}
      <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200/70 dark:border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <HeaderIcon className="w-4 h-4 shrink-0" style={{ color: palette.primary }} aria-hidden="true" />
          <h3 className="text-xs font-mono font-semibold tracking-widest uppercase text-slate-900 dark:text-white truncate">
            {meta.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Panel schließen"
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* LOOK Panel */}
      {openDrawer === 'look' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Centerpiece
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'arc_core', label: 'Arc Core' },
                  { id: 'reactor', label: 'Reactor' },
                  { id: 'orb', label: 'Orb' },
                ] as Array<{ id: Mark58CenterMode; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLook({ center: item.id })}
                  className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
                    look.center === item.id
                      ? 'text-slate-950 border-transparent'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                  style={
                    look.center === item.id
                      ? { backgroundColor: palette.primary }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Farb-Preset
            </p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(MARK58_ACCENTS) as Mark58AccentId[]).map((id) => {
                const p = MARK58_ACCENTS[id];
                const active = look.accent === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeLook({ accent: id })}
                    title={p.label}
                    aria-label={p.label}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      active ? 'scale-110 border-white' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: p.primary }}
                  />
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Hintergrund
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'grid', label: 'Grid' },
                  { id: 'hex', label: 'Hex' },
                  { id: 'stars', label: 'Stars' },
                  { id: 'plain', label: 'Plain' },
                ] as Array<{ id: Mark58BackgroundMode; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLook({ background: item.id })}
                  className={`px-2.5 py-1.5 rounded-lg font-medium border transition-colors ${
                    look.background === item.id
                      ? 'text-slate-950 border-transparent'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                  style={
                    look.background === item.id
                      ? { backgroundColor: palette.primary }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Motion & Effekte
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'full', label: 'Full' },
                  { id: 'calm', label: 'Calm' },
                  { id: 'still', label: 'Still' },
                ] as Array<{ id: Mark58MotionMode; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLook({ motion: item.id })}
                  className={`px-2.5 py-1.5 rounded-lg font-medium border transition-colors ${
                    look.motion === item.id
                      ? 'text-slate-950 border-transparent'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                  style={
                    look.motion === item.id
                      ? { backgroundColor: palette.primary }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              {(
                [
                  { key: 'scanlines', label: 'Scanlines' },
                  { key: 'glow', label: 'Glow' },
                  { key: 'parallax', label: 'Parallax' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.key}
                  className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={look[opt.key]}
                    onChange={(e) =>
                      onChangeLook({ [opt.key]: e.target.checked })
                    }
                    className="accent-sky-500"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MEMORY Panel */}
      {openDrawer === 'memory' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Fakten, die JARVIS dauerhaft über dich berücksichtigt (z. B. Arbeitsweg,
            Vorlieben oder gewünschter Stil). Begrüßungen und Fragen werden bewusst
            nicht gespeichert.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = newFact.trim();
              if (!clean) return;
              onAddMemory(clean);
              setNewFact('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newFact}
              onChange={(e) => setNewFact(e.target.value)}
              placeholder="Neuen Fakt speichern, z. B. Ich fahre mit dem Fahrrad zur Arbeit"
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
            <button
              type="submit"
              disabled={!newFact.trim()}
              className="h-10 px-3.5 rounded-xl text-xs font-medium text-slate-950 inline-flex items-center gap-1.5 disabled:opacity-45"
              style={{ backgroundColor: palette.primary }}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Merken
            </button>
          </form>

          {memories.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
              Noch keine Fakten gespeichert. Sag JARVIS z. B. „Merk dir, dass ich gerne draußen jogge.“
            </p>
          ) : (
            <ul className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {memories.map((fact) => (
                <li
                  key={fact.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-100/80 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="text-slate-900 dark:text-slate-100 break-words">
                      {fact.text}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {fact.createdAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveMemory(fact.id)}
                    aria-label="Fakt löschen"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* REMINDERS Panel */}
      {openDrawer === 'reminders' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const title = newReminderTitle.trim();
              if (!title) return;
              onAddReminder(title, newReminderTime.trim());
              setNewReminderTitle('');
              setNewReminderTime('');
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={newReminderTitle}
              onChange={(e) => setNewReminderTitle(e.target.value)}
              placeholder="Neue Erinnerung, z. B. Fenster schließen"
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
            <input
              type="text"
              value={newReminderTime}
              onChange={(e) => setNewReminderTime(e.target.value)}
              placeholder="Zeit (z. B. 18:30)"
              className="w-full sm:w-36 h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
            <button
              type="submit"
              disabled={!newReminderTitle.trim()}
              className="h-10 px-3.5 rounded-xl text-xs font-medium text-slate-950 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
              style={{ backgroundColor: palette.primary }}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Hinzufügen
            </button>
          </form>

          {reminders.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
              Keine Erinnerungen aktiv. Sag JARVIS z. B. „Erinnere mich um 19:00 ans Lüften.“
            </p>
          ) : (
            <ul className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {reminders.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-100/80 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 px-3.5 py-2.5 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => onToggleReminder(item.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                  >
                    {item.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span
                      className={`truncate ${
                        item.completed
                          ? 'line-through text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.time && (
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {item.time}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveReminder(item.id)}
                    aria-label="Erinnerung löschen"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* SYSTEM Panel */}
      {openDrawer === 'system' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-around gap-5 py-1">
            <RingGauge
              label="CPU"
              percent={systemMetrics?.cpuPercent ?? null}
              sublabel={systemMetrics ? `${systemMetrics.cpuCores} Cores` : undefined}
              accentColor={palette.primary}
              size={88}
            />
            <RingGauge
              label="RAM"
              percent={systemMetrics?.memoryPercent ?? null}
              sublabel={
                systemMetrics
                  ? `${systemMetrics.memoryUsedGb}/${systemMetrics.memoryTotalGb} GB`
                  : undefined
              }
              accentColor="#818cf8"
              size={88}
            />
            <RingGauge
              label="DISK"
              percent={systemMetrics?.diskPercent ?? null}
              sublabel={
                systemMetrics?.diskUsedGb !== null && systemMetrics?.diskTotalGb !== null
                  ? `${systemMetrics?.diskUsedGb}/${systemMetrics?.diskTotalGb} GB`
                  : undefined
              }
              accentColor="#34d399"
              size={88}
            />
          </div>

          {systemMetrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/6 px-3 py-2.5">
                <p className="text-slate-500 dark:text-slate-400 text-[10px]">HOST</p>
                <p className="text-slate-900 dark:text-white truncate mt-0.5">
                  {systemMetrics.hostname}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/6 px-3 py-2.5">
                <p className="text-slate-500 dark:text-slate-400 text-[10px]">ARCH</p>
                <p className="text-slate-900 dark:text-white mt-0.5">
                  {systemMetrics.platform}/{systemMetrics.arch}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/6 px-3 py-2.5">
                <p className="text-slate-500 dark:text-slate-400 text-[10px]">LOAD (1M)</p>
                <p className="text-slate-900 dark:text-white mt-0.5">
                  {systemMetrics.loadAvg1m}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/6 px-3 py-2.5">
                <p className="text-slate-500 dark:text-slate-400 text-[10px]">UPTIME</p>
                <p className="text-slate-900 dark:text-white mt-0.5">
                  {formatUptime(systemMetrics.uptimeSeconds)}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VOICE Panel (Edge TTS) */}
      {openDrawer === 'voice' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={ttsSettings.enabled}
                onChange={(e) =>
                  onChangeTtsSettings({ enabled: e.target.checked })
                }
                className="accent-sky-500"
              />
              <span>Antworten automatisch vorlesen (Edge TTS Neural)</span>
            </label>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
              <span>Tempo</span>
              <input
                type="range"
                min={-20}
                max={25}
                step={5}
                value={ttsSettings.ratePercent}
                onChange={(e) =>
                  onChangeTtsSettings({ ratePercent: Number(e.target.value) })
                }
                aria-label="Sprechtempo"
                className="w-24 accent-sky-500"
              />
              <span className="w-10 text-right tabular-nums">
                {ttsSettings.ratePercent >= 0 ? `+${ttsSettings.ratePercent}%` : `${ttsSettings.ratePercent}%`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {EDGE_TTS_VOICES.map((voice) => {
              const active = ttsSettings.voice === voice.id;
              return (
                <div
                  key={voice.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-slate-900/8 dark:bg-white/10'
                      : 'bg-slate-100/70 dark:bg-white/4 border-slate-200 dark:border-white/10'
                  }`}
                  style={active ? { borderColor: palette.primary } : undefined}
                >
                  <button
                    type="button"
                    onClick={() => onChangeTtsSettings({ voice: voice.id })}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{voice.label}</span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {voice.gender}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                      {voice.style}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={isTestingVoice}
                    onClick={() => {
                      onChangeTtsSettings({ voice: voice.id });
                      onTestVoice(voice.id);
                    }}
                    aria-label={`${voice.label} testen`}
                    title={`${voice.label} testen`}
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-slate-950 disabled:opacity-50"
                    style={{ backgroundColor: palette.primary }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
