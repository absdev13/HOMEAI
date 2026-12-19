import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildJarvisSystemInstruction,
  formatJarvisTranscriptInput,
  sanitizeJarvisContext,
  sanitizeJarvisMessages,
} from './jarvisPrompt.ts';

test('sanitizeJarvisMessages filters invalid entries and limits count', () => {
  const input = [
    { role: 'system', text: 'bad role' },
    { role: 'user', text: '   ' },
    ...Array.from({ length: 15 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      text: `msg-${i}`,
    })),
  ];
  const cleaned = sanitizeJarvisMessages(input);
  assert.equal(cleaned.length, 12);
  assert.equal(cleaned[0].text, 'msg-3');
  assert.equal(cleaned[11].text, 'msg-14');
});

test('sanitizeJarvisContext clamps values, memory facts, reminders, and strips bad numbers', () => {
  const ctx = sanitizeJarvisContext({
    locationName: '  Berlin  ',
    temperature: 4.2,
    humidity: Number.NaN,
    memoryFacts: ['  Fährt Fahrrad  ', ''],
    reminders: [{ title: 'Schirm mitnehmen', time: '08:00', completed: false }],
    systemCpuPercent: 24,
    savedCities: [
      { name: 'München', temperature: 1, condition: 'Nebel' },
      { name: '', temperature: 99, condition: 'invalid' },
    ],
  });
  assert.equal(ctx.locationName, 'Berlin');
  assert.equal(ctx.temperature, 4.2);
  assert.equal(ctx.humidity, null);
  assert.deepEqual(ctx.memoryFacts, ['Fährt Fahrrad']);
  assert.equal(ctx.reminders?.length, 1);
  assert.equal(ctx.systemCpuPercent, 24);
  assert.equal(ctx.savedCities?.length, 1);
  assert.equal(ctx.savedCities?.[0].name, 'München');
});

test('buildJarvisSystemInstruction includes Mark-LVIII memory, reminders, system metrics, and weather', () => {
  const prompt = buildJarvisSystemInstruction(
    {
      locationName: 'Berlin',
      temperature: 4,
      condition: 'Bedeckt',
      europeanAqi: 44,
      aqiLabel: 'Mäßig',
      systemCpuPercent: 18,
      systemMemoryPercent: 52,
      memoryFacts: ['Pendelt mit dem Rad'],
      reminders: [{ title: 'Müll rausbringen', time: '19:30', completed: false }],
      savedCities: [{ name: 'Hamburg', temperature: 6, condition: 'Bedeckt' }],
    },
    '2026-12-18T17:00:00.000Z'
  );
  assert.match(prompt, /Mark LVIII/);
  assert.match(prompt, /Berlin/);
  assert.match(prompt, /4 °C/);
  assert.match(prompt, /EU-AQI 44 \(Mäßig\)/);
  assert.match(prompt, /CPU 18%/);
  assert.match(prompt, /Pendelt mit dem Rad/);
  assert.match(prompt, /Müll rausbringen \(19:30\)/);
  assert.match(prompt, /Hamburg: 6 °C/);
});

test('formatJarvisTranscriptInput returns plain text for single turn and transcript for multi-turn', () => {
  assert.equal(
    formatJarvisTranscriptInput([{ role: 'user', text: 'Hallo' }]),
    'Hallo'
  );
  const multi = formatJarvisTranscriptInput([
    { role: 'user', text: 'Wie kalt ist es?' },
    { role: 'assistant', text: 'Es sind 4 Grad.' },
    { role: 'user', text: 'Und morgen?' },
  ]);
  assert.match(multi, /Nutzer: Wie kalt ist es\?/);
  assert.match(multi, /JARVIS: Es sind 4 Grad\./);
  assert.match(multi, /Aktuelle Anfrage des Nutzers:\nUnd morgen\?/);
});
