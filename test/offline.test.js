import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventory,verifyKit} from '../tools/verify-kit.mjs';
import {health,probePython} from '../src/health.js';
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),'offline-kit-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
test('offline health reports missing Python and permits local non-Office tools',async t=>{const dir=await fixture(t),templateDir=join(dir,'templates'),outputDir=join(dir,'output');await mkdir(templateDir);const r=await health({templateDir,outputDir,pythonPath:''});assert.equal(r.storage.ready,true);assert.equal(r.core_ready,true);assert.equal(r.office_ready,false);assert.equal(r.network_required,false);assert.equal((await probePython('python')).ready,false);});
test('kit inventory rejects tampered, extra and missing files',async t=>{const dir=await fixture(t);await writeFile(join(dir,'plugin.tgz'),'sample');await writeFile(join(dir,'helper'),'test');const manifest={schema:1,package:'dsh-template-center',version:'0.1.0-alpha.4',files:await inventory(dir)};await writeFile(join(dir,'offline-manifest.json'),JSON.stringify(manifest));await verifyKit(dir,{integrityOnly:true});await writeFile(join(dir,'helper'),'changed');await assert.rejects(verifyKit(dir,{integrityOnly:true}),/integrity/);await writeFile(join(dir,'helper'),'test');await writeFile(join(dir,'extra'),'x');await assert.rejects(verifyKit(dir,{integrityOnly:true}),/integrity/);await rm(join(dir,'extra'));await rm(join(dir,'helper'));await assert.rejects(verifyKit(dir,{integrityOnly:true}),/integrity/);});
test('kit inventory excludes manifest and uses relative paths',async t=>{const dir=await fixture(t);await mkdir(join(dir,'tools'));await writeFile(join(dir,'tools','helper'),'x');await writeFile(join(dir,'offline-manifest.json'),'{}');assert.deepEqual(Object.keys(await inventory(dir)),['tools/helper']);});
