import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describeEuropeanAqi,
  describeUvIndex,
  describeWeatherCode,
  formatHourLabel,
  parseCoordinates,
  windDirectionLabel,
} from './weatherHelpers';

test('describeWeatherCode maps WMO codes to German labels and categories', () => {
  assert.deepEqual(describeWeatherCode(0), { label: 'Klarer Himmel', category: 'clear' });
  assert.deepEqual(describeWeatherCode(63), { label: 'Regen', category: 'rain' });
  assert.deepEqual(describeWeatherCode(95), { label: 'Gewitter', category: 'storm' });
  assert.deepEqual(describeWeatherCode(73), { label: 'Schneefall', category: 'snow' });
});

test('windDirectionLabel converts degrees to German compass directions', () => {
  assert.equal(windDirectionLabel(0), 'N');
  assert.equal(windDirectionLabel(45), 'NO');
  assert.equal(windDirectionLabel(90), 'O');
  assert.equal(windDirectionLabel(180), 'S');
  assert.equal(windDirectionLabel(270), 'W');
  assert.equal(windDirectionLabel(359), 'N');
});

test('describeEuropeanAqi and describeUvIndex return expected ratings', () => {
  assert.equal(describeEuropeanAqi(15).label, 'Sehr gut');
  assert.equal(describeEuropeanAqi(32).label, 'Gut');
  assert.equal(describeEuropeanAqi(55).label, 'Mäßig');
  assert.equal(describeEuropeanAqi(72).label, 'Schlecht');
  assert.equal(describeEuropeanAqi(null).label, 'Keine Daten');
  assert.equal(describeUvIndex(1.5).label, 'Niedrig');
  assert.equal(describeUvIndex(4.5).label, 'Mäßig');
  assert.equal(describeUvIndex(9).label, 'Sehr hoch');
});

test('parseCoordinates validates bounds and rejects malformed inputs', () => {
  assert.deepEqual(parseCoordinates('52.52', '13.405'), { lat: 52.52, lon: 13.405 });
  assert.equal(parseCoordinates('95', '13.4'), null);
  assert.equal(parseCoordinates('52', '190'), null);
  assert.equal(parseCoordinates('abc', '13'), null);
  assert.equal(formatHourLabel('2026-12-18T14:00'), '14:00');
});
