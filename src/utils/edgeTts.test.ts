import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_EDGE_TTS_VOICE,
  cleanTextForSpeech,
  sanitizeEdgeTtsInput,
} from './edgeTts.ts';

test('cleanTextForSpeech strips markdown noise and collapses whitespace', () => {
  assert.equal(
    cleanTextForSpeech('**Hallo**, hier ist `JARVIS`! [Link](https://example.com)   bereit.'),
    'Hallo, hier ist JARVIS! Link bereit.'
  );
});

test('sanitizeEdgeTtsInput enforces voice allowlist and clamps rate/pitch', () => {
  const valid = sanitizeEdgeTtsInput({
    text: 'Test Ausgabe',
    voice: 'de-DE-KatjaNeural',
    ratePercent: 90,
    pitchHz: -50,
  });
  assert.deepEqual(valid, {
    text: 'Test Ausgabe',
    voice: 'de-DE-KatjaNeural',
    rate: '+35%',
    pitch: '-10Hz',
  });

  const fallback = sanitizeEdgeTtsInput({
    text: 'Hallo',
    voice: 'evil-voice-name',
  });
  assert.equal(fallback?.voice, DEFAULT_EDGE_TTS_VOICE);
  assert.equal(fallback?.rate, '+0%');
  assert.equal(fallback?.pitch, '-2Hz');
});

test('sanitizeEdgeTtsInput rejects empty text or non-object payloads', () => {
  assert.equal(sanitizeEdgeTtsInput(null), null);
  assert.equal(sanitizeEdgeTtsInput({ text: '   ' }), null);
});
