import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,realpath,readFile,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventory,verifyKit,compareInventory,describeInventoryDiff,assertPublishableInventory,assertKitPlatform} from '../tools/verify-kit.mjs';
import {auditPortableTree,assertPortableManifest,portablePolicy} from '../tools/portable-linux.mjs';
import {health,probePython} from '../src/health.js';
import {resolvePython,selectSystemPython,trustedSystemPython} from '../src/runtime.js';
import {harnessVersions,harnessRange,desktopTargets,isSupportedHarness} from '../tools/compatibility.mjs';
const packageVersion=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),'offline-kit-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
test('offline health reports missing Python and permits local non-Office tools',async t=>{const dir=await fixture(t),templateDir=join(dir,'templates'),outputDir=join(dir,'output');await mkdir(templateDir);const r=await health({templateDir,outputDir,pythonPath:join(dir,'missing-python')});assert.equal(r.storage.ready,true);assert.equal(r.core_ready,true);assert.equal(r.office_ready,false);assert.equal(r.network_required,false);assert.equal((await probePython('python')).ready,false);});
test('health initializes and reports both configured storage paths',async t=>{
 const dir=await fixture(t),templateDir=join(dir,'new-templates'),outputDir=join(dir,'new-output');
 const config={templateDir,outputDir,pythonPath:join(dir,'missing-python')};
 const r=await health(config);
 assert.equal(r.storage.ready,true);
 // roots() returns canonical paths. Windows TEMP may contain an 8.3 alias
 // such as RUNNER~1, and other platforms may use a symlinked temp root.
 assert.equal(r.storage.template_dir,await realpath(templateDir));
 assert.equal(r.storage.output_dir,await realpath(outputDir));
 assert((await lstat(r.storage.template_dir)).isDirectory());
 assert((await lstat(r.storage.output_dir)).isDirectory());
 assert.equal(r.core_ready,true);
 assert.equal(r.office_ready,false);
 // Rechecking health must leave existing templates and output files intact.
 await writeFile(join(templateDir,'existing.md'),'original template');
 await writeFile(join(outputDir,'existing.txt'),'original output');
 const again=await health(config);
 assert.deepEqual(again.storage,r.storage);
 assert.equal(await readFile(join(templateDir,'existing.md'),'utf8'),'original template');
 assert.equal(await readFile(join(outputDir,'existing.txt'),'utf8'),'original output');
});
test('kit inventory rejects tampered, extra and missing files',async t=>{const dir=await fixture(t);await writeFile(join(dir,'plugin.tgz'),'sample');await writeFile(join(dir,'helper'),'test');const manifest={schema:1,package:'dsh-template-center',version:packageVersion,dsh:harnessRange,harnessVersions,desktopTargets,files:await inventory(dir)};await writeFile(join(dir,'offline-manifest.json'),JSON.stringify(manifest));await verifyKit(dir,{integrityOnly:true});await writeFile(join(dir,'helper'),'changed');await assert.rejects(verifyKit(dir,{integrityOnly:true}),/integrity/);await writeFile(join(dir,'helper'),'test');await writeFile(join(dir,'extra'),'x');await assert.rejects(verifyKit(dir,{integrityOnly:true}),/integrity/);await rm(join(dir,'extra'));await rm(join(dir,'helper'));await assert.rejects(verifyKit(dir,{integrityOnly:true}),/integrity/);});
test('kit inventory excludes manifest and uses relative paths',async t=>{const dir=await fixture(t);await mkdir(join(dir,'tools'));await writeFile(join(dir,'tools','helper'),'x');await writeFile(join(dir,'offline-manifest.json'),'{}');assert.deepEqual(Object.keys(await inventory(dir)),['tools/helper']);});

test('reports missing dotfiles, unexpected files and modified content separately',async t=>{
 const dir=await fixture(t);await mkdir(join(dir,'runtime','.bin'),{recursive:true});await writeFile(join(dir,'runtime','.bin','helper'),'dotfile');await writeFile(join(dir,'plugin.tgz'),'original');
 const manifest={schema:1,package:'dsh-template-center',version:packageVersion,dsh:harnessRange,harnessVersions,desktopTargets,files:await inventory(dir)};await writeFile(join(dir,'offline-manifest.json'),JSON.stringify(manifest));
 await verifyKit(dir,{integrityOnly:true});
 await rm(join(dir,'runtime','.bin','helper'));await writeFile(join(dir,'plugin.tgz'),'modified');await writeFile(join(dir,'extra.txt'),'extra');
 const diff=compareInventory(manifest.files,await inventory(dir));
 assert.deepEqual(diff,{missing:['runtime/.bin/helper'],extra:['extra.txt'],modified:['plugin.tgz']});
 await assert.rejects(verifyKit(dir,{integrityOnly:true}),e=>e.message===describeInventoryDiff(diff)&&e.message.includes('MISSING (1)')&&e.message.includes('EXTRA (1)')&&e.message.includes('MODIFIED (1)'));
});
test('publishing allows pinned vendor dotfiles but rejects credentials and modified dotfiles',()=>{
 const p='runtime/node/node_modules/npm/.npmrc';
 assert.doesNotThrow(()=>assertPublishableInventory({[p]:'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'}));
 assert.throws(()=>assertPublishableInventory({[p]:'changed'}),/Unapproved hidden/);
 assert.throws(()=>assertPublishableInventory({'runtime/.env':'secret'}),/Unapproved hidden/);
});

test('kit relocation retries Windows transient locks but never replaces an existing target',async t=>{
  const {relocateKit}=await import('../tools/relocate-kit.mjs');
  const dir=await fixture(t),from=join(dir,'from'),to=join(dir,'to');
  await mkdir(from);await writeFile(join(from,'file'),'verified');
  const fs=await import('node:fs/promises');let calls=0;
  await relocateKit(from,to,{move:async(a,b)=>{if(++calls<3)throw Object.assign(Error('locked'),{code:'EPERM'});await fs.rename(a,b);},wait:async()=>{}});
  assert.equal(calls,3);assert.equal(await fs.readFile(join(to,'file'),'utf8'),'verified');
  await mkdir(from);await assert.rejects(relocateKit(from,to),/refusing to overwrite/);
  await assert.rejects(relocateKit(from,join(dir,'new'),{move:async()=>{throw Object.assign(Error('invalid'),{code:'EINVAL'});},wait:async()=>{throw Error('unexpected retry');}}),/invalid/);
  await assert.rejects(relocateKit(from,join(dir,'new'),{move:async()=>{throw Object.assign(Error('locked'),{code:'EBUSY'});},wait:async()=>{},retries:1}),/locked/);
});

test('rejects kits targeting another Desktop or Harness runtime',async t=>{
 const dir=await fixture(t);await writeFile(join(dir,'plugin.tgz'),'package');
 const manifest={schema:1,package:'dsh-template-center',version:packageVersion,dsh:harnessRange,harnessVersions,desktopTargets,files:await inventory(dir)};
 await writeFile(join(dir,'offline-manifest.json'),JSON.stringify(manifest));
 await verifyKit(dir,{integrityOnly:true});
 manifest.dsh='0.2.2-rc.3';await writeFile(join(dir,'offline-manifest.json'),JSON.stringify(manifest));
 await assert.rejects(verifyKit(dir,{integrityOnly:true}),/compatibility matrix mismatch/);
});

test('compatibility allowlist is exact, not an open-ended prerelease range',()=>{
 for(const version of ['0.2.2-rc.3','0.2.2-rc.5','0.2.3-alpha.3'])assert.equal(isSupportedHarness(version),true);
 for(const version of ['0.2.2-rc.2','0.2.2-rc.4','0.2.2-rc.50','0.2.2','0.2.3-alpha.4','0.3.0','0.2.2-rc.5+custom',''])assert.equal(isSupportedHarness(version),false);
});


test('auto Python probes only trusted paths, deduplicates canonical executables and skips unusable versions',async()=>{
 const attempted=[];
 const r=await selectSystemPython({paths:['unsafe','old','alias','new'],trust:async p=>({old:'/usr/bin/python3.9',alias:'/usr/bin/python3.9',new:'/usr/bin/python3.12'}[p]),probe:async p=>{attempted.push(p);return p.endsWith('3.12')?{ready:true,version:'3.12.12'}:{ready:false};}});
 assert.deepEqual(attempted,['/usr/bin/python3.9','/usr/bin/python3.12']);assert.equal(r.source,'system');assert.equal(r.version,'3.12.12');
 assert.equal((await selectSystemPython({paths:['bad'],trust:async()=>undefined})).ready,false);
 assert.equal(await trustedSystemPython('python3'),undefined);
});
test('explicit Python is authoritative; invalid config does not silently fall back',async t=>{
 const dir=await fixture(t),r=await resolvePython({pythonPath:join(dir,'missing')});
 assert.equal(r.source,'configured');assert.equal(r.ready,false);
 const relative=await resolvePython({pythonPath:'python3'});assert.equal(relative.ready,false);assert.equal(relative.source,'configured');
});


test('Linux installer Python preference is version scoped and rejects unsafe files',{skip:process.platform!=='linux'},async t=>{
 const {recordLinuxPythonSelection,readLinuxPythonSelection}=await import('../src/linux-python-selection.js');
 const dir=await fixture(t),version=packageVersion;
 const target=join(dir,'versions',version);await mkdir(target,{recursive:true,mode:0o700});
 assert.equal(await readLinuxPythonSelection(version,dir),null);
 await recordLinuxPythonSelection(version,'/opt/approved/python3',dir);
 assert.equal(await readLinuxPythonSelection(version,dir),'/opt/approved/python3');
 assert.equal(await readLinuxPythonSelection('0.0.0',dir),null);
 await assert.rejects(recordLinuxPythonSelection(version,'python3',dir),/Invalid/);
 const {chmod}=await import('node:fs/promises');await chmod(join(target,'python-selection.json'),0o666);
 await assert.rejects(readLinuxPythonSelection(version,dir),/Unsafe/);
});

test('portable Linux metadata only admits audited runtime-free Linux lightweight kit',()=>{
 const digest='a'.repeat(64),m={platform:'linux',arch:'any',kind:'preinstalled-preview',python:{mode:'preinstalled'},files:{'plugin.tgz':digest,'tools/install-offline.sh':digest},portablePayload:{policy:portablePolicy,archiveSha256:digest}};
 assert.doesNotThrow(()=>assertPortableManifest(m));
 if(process.platform==='linux')assert.doesNotThrow(()=>assertKitPlatform(m));else assert.throws(()=>assertKitPlatform(m),/OS\/architecture mismatch/);
 for(const invalid of [{...m,kind:'self-contained'},{...m,platform:'win32'},{...m,arch:'x64'},{...m,python:{mode:'bundled'}},{...m,nodeRuntime:{mode:'bundled'}},{...m,files:{...m.files,'runtime/node/node':digest}},{...m,files:{...m.files,'native.node':digest}},{...m,portablePayload:{policy:portablePolicy,archiveSha256:'b'.repeat(64)}},{...m,portablePayload:undefined}])assert.throws(()=>assertPortableManifest(invalid),/portable|Architecture-specific/i);
 const wrong=process.arch==='x64'?'arm64':'x64';
 assert.throws(()=>assertKitPlatform({platform:process.platform,arch:wrong,kind:'self-contained'}),/OS\/architecture mismatch/);
 assert.throws(()=>assertKitPlatform({platform:process.platform,arch:wrong,kind:'preinstalled-preview'}),/OS\/architecture mismatch/);
});
test('portable payload audits bundled dependency files and rejects native artifacts and install hooks',async t=>{
 const dir=await fixture(t),dep=join(dir,'node_modules','example');await mkdir(dep,{recursive:true});
 const pkg=join(dep,'package.json');await writeFile(pkg,JSON.stringify({name:'example',version:'1.0.0'}));await writeFile(join(dep,'index.js'),'export default 1;');
 assert.equal((await auditPortableTree(dir)).files,2);
 await writeFile(join(dep,'native.node'),'not even binary');await assert.rejects(auditPortableTree(dir),/Architecture-specific/);await rm(join(dep,'native.node'));
 await writeFile(join(dep,'hidden-payload'),Buffer.from([0x7f,0x45,0x4c,0x46,0,0xff]));await assert.rejects(auditPortableTree(dir),/binary/i);await rm(join(dep,'hidden-payload'));
 for(const bad of [{cpu:['x64']},{libc:['glibc']},{scripts:{install:'node install.js'}},{optionalDependencies:{'native-addon':'1.0.0'}}]){await writeFile(pkg,JSON.stringify({name:'example',...bad}));await assert.rejects(auditPortableTree(dir),/Platform-specific/);}
 await writeFile(pkg,JSON.stringify({name:'example'}));await mkdir(join(dir,'runtime'));await assert.rejects(auditPortableTree(dir),/Bundled runtime/);
});
