export interface EdgeTtsVoiceOption {
  id: string;
  label: string;
  gender: 'Männlich' | 'Weiblich';
  style: string;
}

export const DEFAULT_EDGE_TTS_VOICE = 'de-DE-ConradNeural';

export const EDGE_TTS_VOICES: EdgeTtsVoiceOption[] = [
  {
    id: 'de-DE-ConradNeural',
    label: 'Conrad',
    gender: 'Männlich',
    style: 'Ruhig & souverän (JARVIS-Stil)',
  },
  {
    id: 'de-DE-KillianNeural',
    label: 'Killian',
    gender: 'Männlich',
    style: 'Klar & natürlich',
  },
  {
    id: 'de-DE-FlorianMultilingualNeural',
    label: 'Florian',
    gender: 'Männlich',
    style: 'Modern & mehrsprachig',
  },
  {
    id: 'de-DE-KatjaNeural',
    label: 'Katja',
    gender: 'Weiblich',
    style: 'Freundlich & präzise',
  },
  {
    id: 'de-DE-AmalaNeural',
    label: 'Amala',
    gender: 'Weiblich',
    style: 'Warm & angenehm',
  },
  {
    id: 'de-DE-SeraphinaMultilingualNeural',
    label: 'Seraphina',
    gender: 'Weiblich',
    style: 'Modern & mehrsprachig',
  },
];

const ALLOWED_VOICES = new Set(EDGE_TTS_VOICES.map((v) => v.id));

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/[*_`#>~]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1500);
}

export interface SanitizedEdgeTtsRequest {
  text: string;
  voice: string;
  rate: string;
  pitch: string;
}

export function sanitizeEdgeTtsInput(raw: unknown): SanitizedEdgeTtsRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  if (typeof body.text !== 'string') return null;
  const text = cleanTextForSpeech(body.text);
  if (!text) return null;

  const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
  const voice = ALLOWED_VOICES.has(requestedVoice)
    ? requestedVoice
    : DEFAULT_EDGE_TTS_VOICE;

  const rateNumRaw =
    typeof body.ratePercent === 'number' && Number.isFinite(body.ratePercent)
      ? Math.round(body.ratePercent)
      : 0;
  const rateClamped = Math.max(-25, Math.min(35, rateNumRaw));
  const rate = `${rateClamped >= 0 ? '+' : ''}${rateClamped}%`;

  const pitchNumRaw =
    typeof body.pitchHz === 'number' && Number.isFinite(body.pitchHz)
      ? Math.round(body.pitchHz)
      : -2;
  const pitchClamped = Math.max(-10, Math.min(10, pitchNumRaw));
  const pitch = `${pitchClamped >= 0 ? '+' : ''}${pitchClamped}Hz`;

  return { text, voice, rate, pitch };
}
