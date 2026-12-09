import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
const client=await readFile(new URL('../client.js',import.meta.url),'utf8');
const patch=await readFile(new URL('../cordis.patch.yml',import.meta.url),'utf8');
test('actual client factory registers the bundle page by package name and reads the patch namespace',()=>{
  assert.match(patch,/id:\s*template-center\s*\n\s*name:\s*dsh-template-center/);
  let module,namespace,entry;
  const fakeReact={createElement(){},useState(){},useEffect(){},useRef(){},useSyncExternalStore(){}};
  runInNewContext(client,{window:{__ModuleLoader__:{load(value){assert.equal(value.id,pkg.name);module=value.factory(name=>{assert.equal(name,'react');return fakeReact;});}}}});
  const form={};
  module.apply({
    configForms:{get(id){namespace=id;return form;}},
    effect(fn){return fn();},
    locale:{register(){return ()=>{};}},
    slots:{inject(name,fn){assert.equal(name,'plugins.bundle.config');return fn();},register(config,Page){entry={config,Page};return ()=>{};}},
  });
  assert.equal(namespace,'template-center');
  assert.equal(entry.config.name,'plugins.bundle.config');
  assert.equal(entry.config.key,pkg.name);
  assert.equal(typeof entry.Page,'function');
});
test('web client exports and injects the Host settings and plugin-manager services',()=>{
  assert.equal(pkg.exports['./client'],'./client.js');
  assert.equal(pkg.dsh.client.platform,'web');
  assert(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'));
  assert(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-plugin-manager'));
});
