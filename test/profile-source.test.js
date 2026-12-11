import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,access} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {repairProfileSource,planSource} from '../tools/repair-profile-source.mjs';
import {inventory} from '../tools/verify-kit.mjs';
import {harnessRange,harnessVersions,desktopTargets} from '../tools/compatibility.mjs';
async function setup(t){
 const root=await mkdtemp(join(tmpdir(),'profile-repair-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const kit=join(root,'new kit'),profile=join(root,'profiles','web'),old=join(root,'deleted old','plugin.tgz'),other=join(root,'other.tgz');
 await mkdir(kit);await mkdir(profile,{recursive:true});await writeFile(other,'other');
 const version='0.1.0-alpha.15.2';await writeFile(join(kit,'plugin.tgz'),'current fixture');
 await writeFile(join(kit,'package.json'),JSON.stringify({name:'dsh-template-center',version,engines:{dsh:harnessRange}}));
 await writeFile(join(kit,'offline-manifest.json'),JSON.stringify({schema:1,package:'dsh-template-center',version,dsh:harnessRange,harnessVersions,desktopTargets,platform:process.platform,arch:process.arch,files:await inventory(kit)}));
 const document={name:'profile',dependencies:{'dsh-template-center':'file:'+old,other:'file:'+other},dsh:{profile:{bundles:['dsh-template-center','other']}},custom:{keep:true}};
 const bytes=JSON.stringify(document),lock='old-lock:\n  '+old+'\n',patch='[]\n';
 await writeFile(join(profile,'package.json'),bytes);await writeFile(join(profile,'pnpm-lock.yaml'),lock);await writeFile(join(profile,'cordis.patch.yml'),patch);
 return {kit,profile,old,other,document,bytes,lock,patch,options:{kitDir:kit,profileDir:profile,hostVersion:harnessVersions[0]}};
}
test('deleted old source is not required; exact dependency rebind, backup and immutable unrelated files',async t=>{
 const x=await setup(t);
 const dry=await repairProfileSource(x.options);assert.equal(dry.status,'rebind-needed');assert.equal(dry.oldState,'missing');assert.equal(await readFile(join(x.profile,'package.json'),'utf8'),x.bytes);
 const applied=await repairProfileSource({...x.options,apply:true});assert.equal(applied.status,'rebound');assert.equal(applied.installed,false);assert.equal(applied.action,'install');
 const doc=JSON.parse(await readFile(join(x.profile,'package.json'),'utf8'));assert.equal(doc.dependencies['dsh-template-center'],applied.newSpec);
 assert.deepEqual({...doc,dependencies:{...doc.dependencies,'dsh-template-center':x.document.dependencies['dsh-template-center']}},x.document);
 assert.equal(await readFile(join(x.profile,'pnpm-lock.yaml'),'utf8'),x.lock);assert.equal(await readFile(join(x.profile,'cordis.patch.yml'),'utf8'),x.patch);
 assert.equal(await readFile(join(applied.backup,'package.json'),'utf8'),x.bytes);assert.equal(await readFile(join(applied.backup,'pnpm-lock.yaml'),'utf8'),x.lock);
 await assert.rejects(access(x.old),{code:'ENOENT'});
 assert.equal((await repairProfileSource({...x.options,apply:true})).status,'already-current');
});
test('unrelated missing files and active locks block edits',async t=>{
 const x=await setup(t);
 await rm(x.other);
 const dry=await repairProfileSource(x.options);assert.equal(dry.unrelated[0].name,'other');
 await assert.rejects(repairProfileSource({...x.options,apply:true}),/Other local dependencies/);
 assert.equal(await readFile(join(x.profile,'package.json'),'utf8'),x.bytes);
 await writeFile(x.other,'other');
 await writeFile(join(x.profile,'package.json.lock'),'busy');await assert.rejects(repairProfileSource({...x.options,apply:true}),/Profile is locked/);
 assert.equal(await readFile(join(x.profile,'package.json.lock'),'utf8'),'busy');await rm(join(x.profile,'package.json.lock'));
 await assert.rejects(repairProfileSource({...x.options,hostVersion:'0.0.0',apply:true}),/Unsupported/);
 await writeFile(join(x.kit,'plugin.tgz'),'tampered');await assert.rejects(repairProfileSource({...x.options,apply:true}),/integrity/);
 assert.equal(await readFile(join(x.profile,'package.json'),'utf8'),x.bytes);
});
test('fresh and nonlocal dependency retain normal add; ambiguous direct dependency is rejected',async t=>{
 const x=await setup(t);
 assert.equal((await planSource({},x.profile,join(x.kit,'plugin.tgz'))).action,'add');
 assert.equal((await planSource({dependencies:{'dsh-template-center':'0.1.0'}},x.profile,join(x.kit,'plugin.tgz'))).status,'nonlocal');
 await assert.rejects(planSource({devDependencies:{'dsh-template-center':'file:old.tgz'}},x.profile,join(x.kit,'plugin.tgz')),/Ambiguous/);
});


test('existing old file is not used or overwritten; only new reference is published',async t=>{
 const x=await setup(t);await mkdir(dirname(x.old),{recursive:true});await writeFile(x.old,'not a valid previous archive');
 const result=await repairProfileSource({...x.options,apply:true});assert.equal(result.oldState,'present');assert.equal(result.status,'rebound');
 assert.equal(await readFile(x.old,'utf8'),'not a valid previous archive');
 const doc=JSON.parse(await readFile(join(x.profile,'package.json'),'utf8'));assert.equal(doc.dependencies['dsh-template-center'],result.newSpec);
});


test('ordinary host add does not impose direct-write permissions; shared repair preserves modes and unsafe profile falls back',{skip:process.platform!=='linux'},async t=>{
 const {chmod,stat}=await import('node:fs/promises'),x=await setup(t);
 await chmod(x.profile,0o775);await chmod(join(x.profile,'package.json'),0o664);await chmod(join(x.profile,'pnpm-lock.yaml'),0o664);
 const denied=await repairProfileSource({...x.options,apply:true,hostFallback:true});
 assert.equal(denied.status,'host-maintenance-required');assert.equal(await readFile(join(x.profile,'package.json'),'utf8'),x.bytes);
 const applied=await repairProfileSource({...x.options,apply:true,trustedGroup:true});
 assert.equal(applied.status,'rebound');assert.equal((await stat(x.profile)).mode&0o777,0o775);assert.equal((await stat(join(x.profile,'package.json'))).mode&0o777,0o664);
 assert.equal(await readFile(join(x.profile,'pnpm-lock.yaml'),'utf8'),x.lock);
 const y=await setup(t);await chmod(y.profile,0o777);
 const fallback=await repairProfileSource({...y.options,apply:true,trustedGroup:true,hostFallback:true});
 assert.equal(fallback.status,'host-maintenance-required');assert.match(fallback.issues.join(' '),/writable by other users/);assert.equal(await readFile(join(y.profile,'package.json'),'utf8'),y.bytes);
 await mkdir(dirname(y.old),{recursive:true});await writeFile(y.old,'existing');
 const hostAdd=await repairProfileSource({...y.options,apply:true,onlyMissing:true,trustedGroup:true,hostFallback:true});
 assert.equal(hostAdd.status,'host-add');assert.equal(hostAdd.action,'add');assert.equal(await readFile(join(y.profile,'package.json'),'utf8'),y.bytes);
});
