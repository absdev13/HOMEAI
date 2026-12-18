import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseConfiguredHaUrl,
  validateHaServiceCall,
} from './haProxyValidation';

test('parseConfiguredHaUrl accepts http/https LAN URLs and rejects invalid schemes', () => {
  assert.equal(
    parseConfiguredHaUrl('http://homeassistant.local:8123')?.host,
    'homeassistant.local:8123'
  );
  assert.equal(
    parseConfiguredHaUrl('https://ha.myhome.lan')?.protocol,
    'https:'
  );
  assert.equal(parseConfiguredHaUrl('javascript:alert(1)'), null);
  assert.equal(parseConfiguredHaUrl('file:///etc/passwd'), null);
  assert.equal(parseConfiguredHaUrl(''), null);
});

test('validateHaServiceCall enforces domain allowlist and strict entity_id pattern', () => {
  assert.deepEqual(
    validateHaServiceCall({
      domain: 'light',
      service: 'turn_on',
      entityId: 'light.wohnzimmer_decke',
    }),
    { ok: true }
  );

  assert.equal(
    validateHaServiceCall({
      domain: 'shell_command',
      service: 'reboot',
      entityId: 'light.decke',
    }).ok,
    false
  );

  assert.equal(
    validateHaServiceCall({
      domain: 'light',
      service: '../states',
      entityId: 'light.decke',
    }).ok,
    false
  );

  assert.equal(
    validateHaServiceCall({
      domain: 'light',
      service: 'turn_on',
      entityId: 'invalid entity/path',
    }).ok,
    false
  );
});
