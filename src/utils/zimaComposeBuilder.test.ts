import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildZimaComposeYaml,
  normalizeAppDataPath,
  normalizeHostPort,
  normalizeRegistryImage,
} from './zimaComposeBuilder';

test('normalizeHostPort falls back to 8124 for out-of-range values', () => {
  assert.equal(normalizeHostPort('8124'), 8124);
  assert.equal(normalizeHostPort('1234'), 1234);
  assert.equal(normalizeHostPort('80'), 8124);
  assert.equal(normalizeHostPort('99999'), 8124);
  assert.equal(normalizeHostPort('abc'), 8124);
});

test('normalizeAppDataPath enforces /DATA/AppData prefix and rejects traversal', () => {
  assert.equal(
    normalizeAppDataPath('/DATA/AppData/mein-ha/'),
    '/DATA/AppData/mein-ha'
  );
  assert.equal(
    normalizeAppDataPath('/DATA/AppData/../etc'),
    '/DATA/AppData/ha-dashboard'
  );
  assert.equal(normalizeAppDataPath('/root/bad'), '/DATA/AppData/ha-dashboard');
});

test('files mode uses official node:22-slim image, dist-server bundle, and syncs port and volume', () => {
  const yaml = buildZimaComposeYaml({
    method: 'files',
    hostPort: 8199,
    appDataPath: '/DATA/AppData/ha-home',
    registryImage: '',
  });
  assert.match(yaml, /image: node:22-slim/);
  assert.match(yaml, /zimaos-boot\.mjs/);
  assert.match(yaml, /dist-server\/server\.mjs/);
  assert.match(yaml, /"8199:3000"/);
  assert.match(yaml, /port_map: "8199"/);
  assert.match(yaml, /\/DATA\/AppData\/ha-home:\/app/);
  assert.match(yaml, /NPM_CONFIG_CACHE=\/app\/\.npm-cache/);
  assert.equal(yaml.includes('network_mode: bridge'), false);
  assert.equal(yaml.includes('\t'), false);
  assert.equal(/[<>]/.test(yaml), false);
});

test('registry mode uses sanitized lowercase ghcr image and syncs host port', () => {
  assert.equal(
    normalizeRegistryImage('ghcr.io/absdev13/HOMEAI:latest'),
    'ghcr.io/absdev13/homeai:latest'
  );
  assert.equal(
    normalizeRegistryImage('bad image; rm -rf /'),
    'ghcr.io/absdev13/homeai:latest'
  );
  const yaml = buildZimaComposeYaml({
    method: 'registry',
    hostPort: 8200,
    appDataPath: '/DATA/AppData/ha-dashboard',
    registryImage: 'ghcr.io/absdev13/HOMEAI:latest',
  });
  assert.match(yaml, /image: ghcr\.io\/absdev13\/homeai:latest/);
  assert.match(yaml, /"8200:3000"/);
  assert.match(yaml, /port_map: "8200"/);
  assert.equal(yaml.includes('network_mode: bridge'), false);
  assert.equal(/[<>]/.test(yaml), false);
});
