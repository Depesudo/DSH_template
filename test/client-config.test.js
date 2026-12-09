import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

const root = new URL('../', import.meta.url);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const client = await readFile(new URL('../client.js', import.meta.url), 'utf8');
const patch = await readFile(new URL('../cordis.patch.yml', import.meta.url), 'utf8');

test('bundle config slot is keyed by the npm package name, while ConfigForms uses the patch namespace', () => {
  assert.match(patch, /id:\s*template-center\s*\n\s*name:\s*dsh-template-center/);
  assert.match(client, new RegExp(`key:\\s*['"]${pkg.name}['"]`));
  assert.match(client, /configForms\.get\(['"]template-center['"]\)/);
  assert.match(client, /whileServed\(\[['"]template-center['"]\]/);
});

test('web client exports and injects the Host settings and plugin-manager services', () => {
  assert.equal(pkg.exports['./client'], './client.js');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'));
  assert(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-plugin-manager'));
});
