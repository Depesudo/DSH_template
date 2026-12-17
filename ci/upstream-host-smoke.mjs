// Real published Harness components, isolated profile, no model, no mock tool registry.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,writeFile,readFile,rm,access,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,delimiter,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {harnessRange,harnessVersions} from '../tools/compatibility.mjs';
const [hostArg,kitArg,version,mode='full',upgradeMode='cli']=process.argv.slice(2);
const light=mode==='light',nativeUpgrade=upgradeMode!=='cli';
const coldStore=upgradeMode==='native-cold',migrateStore=upgradeMode==='native-migrate';
assert(['full','light'].includes(mode));assert(!light||process.platform==='linux');
assert(['cli','native','native-cold','native-migrate'].includes(upgradeMode)&&(!nativeUpgrade||light));
assert(harnessVersions.includes(version),'Unexpected matrix version');
const host=await realpath(resolve(hostArg)),kit=await realpath(resolve(kitArg));
const req=createRequire(join(host,'package.json'));
const load=async name=>import(pathToFileURL(req.resolve(name)).href);
const cli=join(host,'node_modules','@deepseek-ai','dsh','lib','bin.js');
const hostPkg=JSON.parse(await readFile(join(host,'node_modules','@deepseek-ai','dsh','package.json'),'utf8'));
assert.equal(hostPkg.version,version);
const {repairProfileSource}=await import(pathToFileURL(join(kit,'tools','repair-profile-source.mjs')).href);
const {getDshRuntimeVersion,evaluatePluginCompatibility}=await load('@deepseek-ai/dsh-app-boot');
assert.equal(getDshRuntimeVersion(),version);
// Windows runners can expose TEMP as an 8.3 alias (RUNNER~1). pnpm records
// absolute virtual-store paths and later compares against canonical cwd.
// Canonicalize the isolated root before constructing any profile or store.
const tempRoot=await realpath(tmpdir());
const dir=await realpath(await mkdtemp(join(tempRoot,'dsh-template-real-host-')));
console.log('Canonical compatibility test root: '+dir);
const home=join(dir,'home'),profile='template-compat',profileDir=join(home,'profiles',profile),store=join(dir,'empty-store');
const localNode=join(kit,'runtime','node');
const env={...process.env,DSH_HOME:home,npm_config_offline:'true',npm_config_registry:'http://127.0.0.1:9/',npm_config_fetch_retries:'0',npm_config_audit:'false',npm_config_fund:'false',npm_config_store_dir:store,npm_config_cache:join(dir,'empty-cache'),COREPACK_ENABLE_NETWORK:'0',CI:'true'};
if(process.platform==='win32'){
  const oldPath=Object.entries(process.env).find(([k])=>k.toLowerCase()==='path')?.[1]??'';
  for(const key of Object.keys(env))if(['path','temp','tmp','tmpdir'].includes(key.toLowerCase()))delete env[key];
  env.Path=oldPath+delimiter+localNode;
  env.TEMP=tempRoot;env.TMP=tempRoot;env.TMPDIR=tempRoot;
}else if(light){
  const python=process.env.TEST_PYTHON_PATH;
  assert(python?.startsWith('/'),'Expected explicit local Python path');
  env.XDG_DATA_HOME=join(dir,'data');
  process.env.XDG_DATA_HOME=env.XDG_DATA_HOME;
  env.PATH=join(host,'node_modules','.bin')+delimiter+(process.env.PATH??'');
}else if(process.platform==='linux'){
  const privateBin=join(kit,'runtime','bin');
  env.PATH=privateBin+delimiter+(process.env.PATH??'');
  const check=spawnSync('pnpm',['--version'],{env:{...env,PATH:privateBin},encoding:'utf8',timeout:10000});
  assert.equal(check.status,0,check.error?.message??check.stderr);
  assert.equal(check.stdout.trim(),'11.28.5');
  console.log('REAL HOST: bundled Linux pnpm shim available without system pnpm; host Node '+process.version);
}
function cliRun(args){
  const p=spawnSync(process.execPath,[cli,...args],{cwd:dir,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024,windowsHide:true});
  if(p.error||p.status!==0)throw Error('Real CLI failed: '+args.join(' ')+'\n'+(p.error?.message??'')+'\n'+p.stdout+'\n'+p.stderr);
  console.log(p.stdout.trim());if(p.stderr)console.log(p.stderr.trim());
  return p.stdout.trim();
}
// Real upgrade test deliberately creates a tiny synthetic previous release
// (never downloads or ships historical plugin content). A second direct
// bundle must survive unchanged. Always remove the old source. Native tests
// distinguish retained store, missing cache at the same location, and migration.
async function testMissingOldSource(){
  const upgrade=light?'web':'template-upgrade',target=join(home,'profiles',upgrade),fixtureRoot=join(dir,light?'下载':'fixture packages');
  await mkdir(target,{recursive:true});await mkdir(fixtureRoot);
  await writeFile(join(target,'package.json'),JSON.stringify({name:'upgrade-fixture',version:'1.0.0',private:true}));
  await writeFile(join(target,'cordis.patch.yml'),'[]\n');
  async function packFixture(name){
    const source=join(fixtureRoot,name),out=join(fixtureRoot,name+'-archive');
    await mkdir(source);await mkdir(out);
    await writeFile(join(source,'package.json'),JSON.stringify({name,version:'0.0.1',description:'Synthetic test only',engines:{dsh:harnessRange},dsh:{bundle:{patch:'./cordis.patch.yml'}}}));
    await writeFile(join(source,'cordis.patch.yml'),'[]\n');
    const npmArgs=['pack',source,'--json','--pack-destination',out,'--ignore-scripts','--offline'];
    const proc=light?spawnSync('npm',npmArgs,{cwd:dir,env,encoding:'utf8',timeout:60000}):spawnSync(process.execPath,[join(kit,'runtime','node','node_modules','npm','bin','npm-cli.js'),...npmArgs],{cwd:dir,env,encoding:'utf8',timeout:60000});
    assert.equal(proc.status,0,(proc.error?.message??'')+'\n'+proc.stdout+'\n'+proc.stderr);
    return join(out,JSON.parse(proc.stdout)[0].filename);
  }
  const old=await packFixture('dsh-template-center'),other=await packFixture('dsh-template-test-other');
  const oldStore=join(dir,'upgrade-old-store'),newStore=join(dir,'upgrade-empty-store');
  cliRun(['plugin','--profile',upgrade,'add',old,'--offline','--ignore-scripts','--store-dir',oldStore]);
  cliRun(['plugin','--profile',upgrade,'add',other,'--offline','--ignore-scripts','--store-dir',oldStore]);
  const manifestFile=join(target,'package.json'),lockFile=join(target,'pnpm-lock.yaml'),patchFile=join(target,'cordis.patch.yml');
  const original=await readFile(manifestFile,'utf8'),before=JSON.parse(original),lock=await readFile(lockFile,'utf8'),patch=await readFile(patchFile,'utf8');
  assert.equal(JSON.parse(await readFile(join(target,'node_modules','dsh-template-center','package.json'),'utf8')).version,'0.0.1');
  assert(before.dependencies?.['dsh-template-test-other']);
  // Remove the previous TGZ in every scenario. Do not conflate the ordinary
  // native add with changing the pnpm store path linked by node_modules.
  await rm(old);await rm(join(fixtureRoot,'dsh-template-center'),{recursive:true,force:true});
  if(!nativeUpgrade||coldStore||migrateStore){
    await rm(oldStore,{recursive:true,force:true});
    await assert.rejects(access(oldStore),{code:'ENOENT'});
  }else await access(oldStore);
  await assert.rejects(access(old),{code:'ENOENT'});
  const preview=await repairProfileSource({kitDir:kit,profileDir:target,hostVersion:version});
  assert.equal(preview.oldState,'missing');assert.equal(preview.status,'rebind-needed');assert.equal(await readFile(manifestFile,'utf8'),original);
  await mkdir(newStore);
  if(light){
    // The user-facing one-command path, with the real published host's
    // installed launcher deliberately omitted from PATH. Never use a mock.
    const launcher=join(host,'node_modules','.bin','dsh');
    const offPath=(env.PATH??'').split(delimiter).filter(p=>p!==join(host,'node_modules','.bin')).join(delimiter);
    const offEnv={...env,PATH:offPath,DSH_CLI_PATH:launcher,npm_config_store_dir:newStore};
    const notOnPath=spawnSync('/bin/sh',['-c','! command -v dsh >/dev/null'],{env:offEnv,encoding:'utf8'});
    assert.equal(notOnPath.status,0,'Expected no global dsh');
    if(nativeUpgrade){
      const selectedStore=migrateStore?newStore:oldStore;
      const nativeEnv={...offEnv,DSH_CLI_PATH:"",DSH_HOST_NODE:"",npm_config_store_dir:selectedStore};
      const pnpm=spawnSync("pnpm",["--version"],{env:nativeEnv,encoding:"utf8",timeout:10000});
      assert.equal(pnpm.status,0,pnpm.stderr);assert.equal(pnpm.stdout.trim(),"11.22.0");
      // Reproduce owner-controlled group-write enterprise permissions and a
      // linked business directory in a real published host profile.
      const {chmod,symlink,stat}=await import('node:fs/promises');
      await chmod(target,0o775);await chmod(manifestFile,0o664);await chmod(lockFile,0o664);
      const business=join(env.XDG_DATA_HOME,'DSH-Template-Center');
      const linked=join(dir,'linked-business');await rm(business,{recursive:true,force:true});await mkdir(linked);await symlink(linked,business,'dir');
      const nativeArgs=[join(kit,"tools","install-offline.sh"),"--native",upgrade];
      if(process.env.TEST_NATIVE_AUTO_PYTHON!=="1")nativeArgs.push(process.env.TEST_PYTHON_PATH);
      const prepared=spawnSync("/bin/sh",nativeArgs,{cwd:dir,env:nativeEnv,input:version+"\ny\n\n",encoding:"utf8",timeout:180000,maxBuffer:8*1024*1024});
      assert.equal(prepared.status,0,(prepared.error?.message??"")+"\n"+prepared.stdout+"\n"+prepared.stderr);
      console.log(prepared.stdout);if(prepared.stderr)console.log(prepared.stderr);
      assert.match(prepared.stdout,/Native installation pending/);assert.doesNotMatch(prepared.stdout,/Installation verified:/);
      const rebound=JSON.parse(await readFile(manifestFile,"utf8"));
      const current=rebound.dependencies["dsh-template-center"].slice(5),retained=dirname(current);
      assert.equal(current,join(env.XDG_DATA_HOME,"DSH-Template-Center-Install","versions",JSON.parse(await readFile(join(kit,"package.json"),"utf8")).version,"preinstalled-preview","plugin.tgz"));
      assert.deepEqual(rebound,{...before,dependencies:{...before.dependencies,"dsh-template-center":"file:"+current}});
      assert.equal(await readFile(lockFile,"utf8"),lock);assert.equal(await readFile(patchFile,"utf8"),patch);
      assert.equal((await stat(target)).mode&0o777,0o775);assert.equal((await stat(manifestFile)).mode&0o777,0o664);
      const {readdir}=await import("node:fs/promises");
      const backups=(await readdir(target)).filter(x=>x.startsWith("template-source-backup-"));assert.equal(backups.length,1);
      assert.equal(await readFile(join(target,backups[0],"package.json"),"utf8"),original);
      assert.equal(await readFile(join(target,backups[0],"pnpm-lock.yaml"),"utf8"),lock);
      await access(current);
      // Actual published host add operation as a backend proxy for native UI.
      // Not an Electron/browser GUI acceptance test. Never switch stores as
      // part of normal native add; keep the original recorded store path.
      const addArgs=["plugin","--profile",upgrade,"add",current,"--offline","--ignore-scripts","--store-dir",selectedStore];
      if(migrateStore){
        // Preserve the original alpha.15.5 failure as a negative regression.
        // pnpm 11.22.0 rejects add across store locations until the host
        // reinstalls. Use the real host maintenance path, not a global config
        // change, lock deletion, or manual node_modules modification.
        assert.throws(()=>cliRun(addArgs),err=>{
          assert.match(err.message,/ERR_PNPM_UNEXPECTED_STORE/);
          console.log("EXPECTED STORE MIGRATION GUARD: "+err.message);
          return true;
        });
        const afterDenied=JSON.parse(await readFile(manifestFile,"utf8"));
        assert.equal(afterDenied.dependencies["dsh-template-center"],"file:"+current);
        assert.equal(afterDenied.dependencies["dsh-template-test-other"],before.dependencies["dsh-template-test-other"]);
        cliRun(["plugin","--profile",upgrade,"install","--offline","--no-frozen-lockfile","--ignore-scripts","--store-dir",selectedStore]);
      }
      // Ordinary add or add after an explicitly reconciled store migration.
      // In native-cold, the original store directory is absent, so add must
      // reconstruct the current plugin from its retained TGZ without old cache.
      if(coldStore)await assert.rejects(access(oldStore),{code:"ENOENT"});
      cliRun(addArgs);
      await access(selectedStore);
      const verified=spawnSync("/bin/sh",[join(retained,"tools","install-offline.sh"),"--verify-native",upgrade],{cwd:dir,env:nativeEnv,encoding:"utf8",timeout:180000,maxBuffer:8*1024*1024});
      assert.equal(verified.status,0,(verified.error?.message??"")+"\n"+verified.stdout+"\n"+verified.stderr);
      assert.match(verified.stdout,/Installation verified:/);console.log(verified.stdout);
      console.log("REAL NATIVE REPAIR BACKEND "+version+" "+upgradeMode+": pnpm 11.22.0, no CLI required for preparation, persistent source, actual host "+(migrateStore?"maintenance install then add":"add")+" and postcheck passed.");
    }else{
    const installed=spawnSync('/bin/sh',[join(kit,'tools','install-offline.sh'),upgrade,process.env.TEST_PYTHON_PATH],{cwd:dir,env:offEnv,input:'y\n',encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
    assert.equal(installed.status,0,(installed.error?.message??'')+'\n'+installed.stdout+'\n'+installed.stderr);
    console.log(installed.stdout);if(installed.stderr)console.log(installed.stderr);
    assert.match(installed.stdout,/Installation verified:/);
    const {readdir}=await import('node:fs/promises');
    const backups=(await readdir(target)).filter(x=>x.startsWith('template-source-backup-'));
    assert.equal(backups.length,1);
    assert.equal(await readFile(join(target,backups[0],'package.json'),'utf8'),original);
    assert.equal(await readFile(join(target,backups[0],'pnpm-lock.yaml'),'utf8'),lock);
    assert.equal(await readFile(patchFile,'utf8'),patch);
    console.log('REAL UNIFIED LINUX '+version+': public installer without global dsh, Chinese old TGZ path, web profile and postcheck passed.');
    }
  }else{
    const rebound=await repairProfileSource({kitDir:kit,profileDir:target,hostVersion:version,apply:true});
    assert.equal(rebound.status,'rebound');assert.equal(rebound.action,'install');assert.equal(rebound.installed,false);
    assert.equal(await readFile(join(rebound.backup,'package.json'),'utf8'),original);assert.equal(await readFile(join(rebound.backup,'pnpm-lock.yaml'),'utf8'),lock);
    assert.equal(await readFile(lockFile,'utf8'),lock);assert.equal(await readFile(patchFile,'utf8'),patch);
    const afterRebind=JSON.parse(await readFile(manifestFile,'utf8'));
    assert.deepEqual(afterRebind,{...before,dependencies:{...before.dependencies,'dsh-template-center':rebound.newSpec}});
    cliRun(['plugin','--profile',upgrade,'install','--offline','--no-frozen-lockfile','--ignore-scripts','--store-dir',newStore]);
  }
  const upgraded=JSON.parse(await readFile(join(target,'node_modules','dsh-template-center','package.json'),'utf8'));
  const expected=JSON.parse(await readFile(join(kit,'package.json'),'utf8'));
  assert.equal(upgraded.version,expected.version);
  assert.equal(JSON.parse(await readFile(join(target,'node_modules','dsh-template-test-other','package.json'),'utf8')).version,'0.0.1');
  const final=JSON.parse(await readFile(manifestFile,'utf8'));
  assert.equal(final.dependencies['dsh-template-test-other'],before.dependencies['dsh-template-test-other']);
  assert.equal(final.dsh?.profile?.bundles?.includes('dsh-template-center'),before.dsh?.profile?.bundles?.includes('dsh-template-center'));
  assert(!(await readFile(lockFile,'utf8')).includes('dsh-template-center-0.0.1.tgz'),'Old fixture TGZ still in lockfile');
  assert.equal(await readFile(patchFile,'utf8'),patch);
  await assert.rejects(access(old),{code:'ENOENT'});
  console.log('REAL INDEPENDENT UPGRADE '+version+' '+mode+' '+upgradeMode+': previous TGZ absent, '+(!nativeUpgrade||migrateStore?'new store':coldStore?'cold cache at original store path':'original store retained')+', current version installed, unrelated plugin and patch retained.');
}
let ctx;
try{
  // Empty explicit profile avoids unrelated bundled/default profile deps.
  await mkdir(profileDir,{recursive:true});
  await writeFile(join(profileDir,'package.json'),JSON.stringify({name:'template-compat-fixture',version:'1.0.0',private:true}));
  await writeFile(join(profileDir,'cordis.patch.yml'),'[]\n');
  assert.equal(cliRun(['--version']),version);
  if(light){
    const p=spawnSync('/bin/sh',[join(kit,'tools','install-offline.sh'),profile,process.env.TEST_PYTHON_PATH],{cwd:dir,env,input:'y\n',encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
    assert.equal(p.status,0,(p.error?.message??'')+'\n'+p.stdout+'\n'+p.stderr);
    console.log(p.stdout);if(p.stderr)console.log(p.stderr);
    console.log('REAL HOST: original lightweight CLI command, no forced persistent kit');
  }else cliRun(['plugin','--profile',profile,'add',join(kit,'plugin.tgz'),'--offline','--ignore-scripts','--store-dir',store]);
  await testMissingOldSource();
  const installed=join(profileDir,'node_modules','dsh-template-center');
  const pkg=JSON.parse(await readFile(join(installed,'package.json'),'utf8'));
  assert.equal(pkg.engines.dsh,harnessRange);
  if(light&&!nativeUpgrade)await assert.rejects(access(join(env.XDG_DATA_HOME,'DSH-Template-Center-Install','versions',pkg.version,'preinstalled-preview')),{code:'ENOENT'});
  assert.equal(evaluatePluginCompatibility(pkg,{},version),undefined,'Actual host compatibility check denied the plugin');
  const denied=evaluatePluginCompatibility({...pkg,engines:{...pkg.engines,dsh:'0.0.0'}},{},version);
  assert(denied&&!denied.exempted,'Actual host must reject an incompatible manifest');
  const loaded=await import(pathToFileURL(join(installed,'index.js')).href);
  const {Context}=await load('@deepseek-ai/cordis');
  ctx=new Context();
  if(version==='0.2.3-alpha.3')await ctx.plugin((await load('@deepseek-ai/dsh-session-projection')).default);
  await ctx.plugin((await load('@deepseek-ai/dsh-system-prompt')).default);
  await ctx.plugin((await load('@deepseek-ai/dsh-tools')).default);
  await ctx.plugin((await load('@deepseek-ai/dsh-skill')).default);
  const native=await load(version==='0.2.3-alpha.3'?'@deepseek-ai/dsh-tool-registry-native':'@deepseek-ai/dsh-tool-executor-native');
  await ctx.plugin(native);
  // Exercise the real published Connection registry (not an HTTP auth mock).
  // Older versions take a browser-auth provider that is unused by in-process
  // dispatch. The owner/non-owner distinction is enforced by the real registry.
  const connection=await load('@deepseek-ai/dsh-client-connection');
  await ctx.plugin({name:'template-center-connection-fixture',apply(c){
    if(version==='0.2.3-alpha.3'){
      new connection.ConnectionAuthentication(c);
      new connection.HostConnectionService(c,[]);
    }else new connection.HostConnectionService(c,[],{});
  }});
  const templateDir=join(dir,'templates'),outputDir=join(dir,'output');
  await mkdir(templateDir);await writeFile(join(templateDir,'hello.md'),'{{topic}}');
  await ctx.plugin(loaded,{templateDir,outputDir,pythonPath:''});
  let counter=0;
  async function call(name,args={}){
    const batch=await ctx.tools.execute({calls:[{type:'tool-call',id:'compat-'+(++counter),name,arguments:JSON.stringify(args)}],signal:new AbortController().signal});
    const result=batch.results[0]?.result;
    assert(result&&!result.isError,name+': '+JSON.stringify(result));
    return result.value;
  }
  async function expectToolError(name,args,fragment){
    const batch=await ctx.tools.execute({calls:[{type:'tool-call',id:'compat-'+(++counter),name,arguments:JSON.stringify(args)}],signal:new AbortController().signal});
    const result=batch.results[0]?.result;
    assert(result?.isError,name+' unexpectedly succeeded: '+JSON.stringify(result));
    if(fragment)assert(JSON.stringify(result).includes(fragment),name+' error did not include '+fragment+': '+JSON.stringify(result));
    return result;
  }
  const skills=await ctx.skills.list();assert(skills.some(s=>s.name==='enterprise-template'),'Bundled Skill not registered in real host');
  const skill=await ctx.skills.get('enterprise-template');assert.match(skill.content,/template_generate/);
  const health=await call('template_health');
  assert.equal(health.core_ready,true);assert.equal(health.office_ready,true);assert.equal(health.python.source,light?'installer':'bundled');
  const {templates}=await call('template_search',{query:'hello'});assert.equal(templates.length,1);
  const detail=await call('template_detail',{id:templates[0].id});assert.deepEqual(detail.fields,['topic']);
  const analysis=await call('template_analyze',{id:detail.id});assert.deepEqual(analysis.fields,['topic']);assert.equal(analysis.content_is_untrusted,true);assert.equal(analysis.review_schema,1);assert(Array.isArray(analysis.structure));
  const output=await call('template_generate',{id:detail.id,sha256:detail.sha256,values:{topic:'REAL_HARNESS_OK'}});
  assert.equal(await readFile(output.path,'utf8'),'REAL_HARNESS_OK');
  const quality=JSON.parse(await readFile(output.quality_path,'utf8'));assert.equal(quality.status,'structural_pass');assert.equal(quality.output_sha256,output.output_sha256);
  // Dispatch through the real Connection exact-route owner gate on each
  // published Harness. This is not a desktop renderer or network-login test.
  const shared=ctx.connection.createSharedFetchHandler('/api');
  const path='/api/dsh-template-center/manage';
  const request=payload=>new Request('http://fixture'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  async function manage(payload,status=200,peer=ctx.connection.browserPeer){
    const response=await shared.fetch(request(payload),peer);
    const raw=await response.text();
    assert.equal(response.status,status,raw);
    return status===200?JSON.parse(raw):raw;
  }
  assert.equal(shared.requestBodyMode({method:'POST',url:new URL('http://fixture'+path)}),'streaming');
  const listing=await manage({action:'list'});
  assert.equal(listing.total,1);
  const library=listing.library;
  const meta={name:'managed.md',category:'fixture',description:'integration',aliases:['check']};
  const data=Buffer.from('{{topic}}').toString('base64');
  await manage({action:'publish',library,meta,data},403,{principal:{kind:'test-non-owner'}});
  await manage({action:'list'},403,{principal:{kind:'test-non-owner'}});
  await manage({action:'analyze-upload',library,name:'managed.md',data},403,{principal:{kind:'test-non-owner'}});
  const preview=await manage({action:'analyze-upload',library,name:'managed.md',data});assert.deepEqual(preview.fields,['topic']);
  assert.equal((await manage({action:'list'})).total,1,'denied write must not publish');
  const first=await manage({action:'publish',library,meta,data});
  assert.equal(first.version,1);
  const semantic=await call('template_search',{query:'Please use managed template for this task',format:'md'});
  assert(semantic.templates.some(x=>x.id===first.id&&x.searchMatch.requiresConfirmation&&x.searchMatch.method==='metadata_phrase'));
  await manage({action:'list',view:'categories'},403,{principal:{kind:'test-non-owner'}});
  const overview=await manage({action:'list',view:'categories'});
  assert.equal(overview.total,2);assert.equal(overview.category_total,2);assert.deepEqual(overview.items,[]);
  assert.deepEqual(overview.categories.find(x=>x.category==='fixture'),{category:'fixture',count:1,registered:1,folder:0});
  const filtered=await manage({action:'list',view:'items',category:'fixture',query:'check',format:'md',sourceType:'registered'});
  assert.deepEqual(filtered.items.map(x=>x.id),[first.id]);
  assert.equal((await manage({action:'list',view:'items',category:'fixture',sourceType:'folder'})).total,0);
  const second=await manage({action:'publish',library,id:first.id,expectedVersion:1,meta:{...meta,category:'updated'}});
  assert.equal(second.version,2);
  assert.equal((await manage({action:'download',library,id:first.id,expectedVersion:2})).data,data);
  assert.equal((await manage({action:'history',library,id:first.id})).length,2);
  assert.equal((await manage({action:'rollback',library,id:first.id,targetVersion:1,expectedVersion:2})).version,3);
  const add={action:'batch-add',library,meta:{...meta,name:'new.md'},data,analysisSha:preview.sha256,fieldDefinitions:preview.fieldDefinitions};
  await manage(add,403,{principal:{kind:'test-non-owner'}});
  const newlyAdded=await manage(add);assert.equal(newlyAdded.version,1);
  assert.match(await manage(add,400),/同名/);
  assert.equal((await manage({action:'history',library,id:newlyAdded.id})).length,1);
  const deletion={action:'delete',library,id:first.id,expectedVersion:3,confirm:true};
  await manage(deletion,403,{principal:{kind:'test-non-owner'}});
  await manage({...deletion,expectedVersion:2},400);
  assert.equal((await manage(deletion)).id,first.id);
  assert(!(await manage({action:'list'})).items.some(x=>x.id===first.id));
  const deletedOverview=await manage({action:'list',view:'categories',sourceType:'registered'});
  assert.equal(deletedOverview.total,1);assert.equal(deletedOverview.categories[0].count,1);assert.deepEqual(deletedOverview.items,[]);
  assert(!(await manage({action:'batch-candidates'})).items.some(x=>x.id===first.id));
  assert(!(await call('template_search',{query:'managed.md'})).templates.some(x=>x.id===first.id));
  await manage({action:'download',library,id:first.id,expectedVersion:3},400);
  await manage({action:'trash',library},403,{principal:{kind:'test-non-owner'}});
  assert.equal((await manage({action:'trash',library})).items[0].historyCount,3);
  const restoration={...deletion,action:'restore-deleted'};
  await manage(restoration,403,{principal:{kind:'test-non-owner'}});
  const restored=await manage(restoration);
  assert.notEqual(restored.id,first.id);assert.equal(restored.version,3);
  assert.equal((await manage({action:'history',library,id:restored.id})).length,3);
  assert.equal((await manage({action:'trash',library})).items.length,0);
  const restoredOverview=await manage({action:'list',view:'categories',sourceType:'registered'});
  assert.equal(restoredOverview.total,2);assert.equal(restoredOverview.categories[0].count,2);
  console.log('REAL CATEGORY BROWSE '+version+': owner-gated summary-only browsing, combined filters, deletion and restoration counts passed.');
  assert.equal(await readFile(join(templateDir,'hello.md'),'utf8'),'{{topic}}');
  assert.equal(await readFile(output.path,'utf8'),'REAL_HARNESS_OK');
  console.log('REAL CONNECTION '+version+': owner-gated template management, logical deletion, search/batch exclusion, history restoration and data preservation passed; non-owner denied.');

  // M1 native tool schema dispatch with installed Python and real owner gate.
  const deriveXml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Fixed</w:t></w:r></w:p><w:p><w:r><w:t>Old report</w:t></w:r></w:p><w:sectPr/></w:body></w:document>';
  const made=spawnSync(health.python.executable,['-I','-B','-c','import io,zipfile,sys\nbuf=io.BytesIO()\nwith zipfile.ZipFile(buf,"w",zipfile.ZIP_DEFLATED) as z:\n z.writestr("[Content_Types].xml", """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>""")\n z.writestr("_rels/.rels", """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>""")\n z.writestr("word/document.xml",sys.argv[1])\nsys.stdout.buffer.write(buf.getvalue())',deriveXml],{windowsHide:true,timeout:10000,maxBuffer:1024*1024});
  assert.equal(made.status,0,String(made.stderr));const deriveData=made.stdout.toString('base64'),deriveMeta={name:'derive.docx',category:'fixture'};
  const derivePreview=await manage({action:'analyze-upload',library,name:deriveMeta.name,data:deriveData});
  const region=derivePreview.deriveCandidates.find(c=>c.text==='Old report');assert(region);
  const policy={schema:1,sha256:derivePreview.sha256,regions:[{location:region.location,sourceSha256:region.sourceSha256,label:'Report',instructions:''}]};
  const approval={action:'publish',library,meta:deriveMeta,data:deriveData,analysisSha:derivePreview.sha256,fieldDefinitions:[],derivePolicy:policy,confirmDerive:true};
  await manage(approval,403,{principal:{kind:'test-non-owner'}});await manage({...approval,confirmDerive:false},400);
  const derivedItem=await manage(approval),derivedDetail=await call('template_detail',{id:derivedItem.id});
  assert(derivedDetail.modes.includes('derive'));assert.equal(derivedDetail.styleSummary.coordinates,'not_measured');
  const derived=await call('template_generate',{id:derivedItem.id,sha256:derivedItem.sha256,version:1,mode:'derive',edits:[{location:region.location,sourceSha256:region.sourceSha256,text:'NEW_REPORT'}]});
  const qr=JSON.parse(await readFile(derived.quality_path,'utf8'));assert.equal(qr.validation.protected_markup_preserved,true);assert.equal(qr.mode,'derive');
  const checkDoc=spawnSync(health.python.executable,['-I','-B','-c','import zipfile,sys; x=zipfile.ZipFile(sys.argv[1]).read("word/document.xml"); assert b"Fixed" in x and b"NEW_REPORT" in x and b"Old report" not in x',derived.path],{windowsHide:true,timeout:10000});
  assert.equal(checkDoc.status,0,String(checkDoc.stderr));console.log('M1 REAL HARNESS '+version+': owner approval and actual native derive dispatch passed.');
  // M3: owner-approved layout policy is stored on the exact template version.
  const verifyPolicy={schema:1,source_sha256:derivedItem.sha256,page_count:'same',
    anchors:[{id:'fixed',text:'Fixed',tolerance_pt:2,fixed:true}],relations:[],forbidden_text:[]};
  const savePolicyArgs={action:'layout-policy-save',library,id:derivedItem.id,expectedVersion:1,expectedRevision:0,policy:verifyPolicy,confirm:true};
  await manage(savePolicyArgs,403,{principal:{kind:'test-non-owner'}});
  await manage({...savePolicyArgs,confirm:false},400);
  const savedLayout=await manage(savePolicyArgs);
  assert.deepEqual(savedLayout.layoutPolicy,verifyPolicy);assert.equal(savedLayout.layoutPolicyRevision,1);
  const loadedLayout=await manage({action:'layout-policy-get',library,id:derivedItem.id,expectedVersion:1});
  assert.deepEqual(loadedLayout.policy,verifyPolicy);assert.equal(loadedLayout.revision,1);
  const detailWithLayout=await call('template_detail',{id:derivedItem.id});
  assert.deepEqual(detailWithLayout.layoutPolicy,verifyPolicy);
  const verifyArgs={id:derivedItem.id,sha256:derivedItem.sha256,version:1,outputPath:derived.path};
  if(light)await expectToolError('template_verify',verifyArgs,'pdfTextPath');
  else{
    assert(health.docx_layout_ready&&health.pdf_text_ready&&health.preview_ready,JSON.stringify(health.document_tools));
    const actual=await call('template_verify',verifyArgs);
    assert.equal(actual.verification.status,'pass',JSON.stringify(actual.verification));
    console.log('REAL HARNESS: empty configuration, bundled DOCX renderer and PDF text measurement PASS');
  }
  await expectToolError('template_verify',{id:derivedItem.id,sha256:derivedItem.sha256,version:1,outputPath:derived.path,
    policy:{...verifyPolicy,forbidden_text:['different']}},'不一致');
  const outside=join(dir,'outside-generated.docx');await writeFile(outside,await readFile(derived.path));
  await expectToolError('template_verify',{id:derivedItem.id,sha256:derivedItem.sha256,version:1,outputPath:outside},'输出目录');
  await expectToolError('template_verify',{id:derivedItem.id,sha256:derivedItem.sha256,version:2,outputPath:derived.path},'版本');
  console.log('M3 REAL HARNESS '+version+': owner-approved version-bound layout policy, saved-policy template_verify, quality provenance and path/version guards passed.');
  // M4: aggregate multiple registered references into an administrator-reviewed family.
  const familyDataA=Buffer.from('# 一、项目概况\n\n项目背景\n').toString('base64');
  const familyDataB=Buffer.from('# 二、项目概况\n\n项目背景\n').toString('base64');
  const familyA=await manage({action:'publish',library,meta:{name:'family-a.md',category:'行政'},data:familyDataA});
  const familyB=await manage({action:'publish',library,meta:{name:'family-b.md',category:'研发'},data:familyDataB});
  const familyMembers=[familyA,familyB].map(x=>({id:x.id,version:x.version,sha256:x.sha256}));
  const familyAnalyzeArgs={action:'family-analyze',library,members:familyMembers,preset:'gongwen'};
  await manage(familyAnalyzeArgs,403,{principal:{kind:'test-non-owner'}});
  const familyAnalysis=await manage(familyAnalyzeArgs);
  const familySection=familyAnalysis.candidates.find(x=>x.kind==='section'&&x.label==='项目概况');
  assert(familySection,'M4 should normalize numbered heading variants across categories');
  const familySaveArgs={action:'family-save',library,name:'Real Harness family',description:'M4 integration',preset:'gongwen',
    members:familyMembers,analysisId:familyAnalysis.analysisId,
    sections:[{candidateKey:familySection.candidateKey,required:true}],
    exceptions:[{label:'专项说明',reason:'仅在适用业务场景中使用',sourceIds:[familyB.id]}],
    expectedRevision:0,confirm:true};
  await manage(familySaveArgs,403,{principal:{kind:'test-non-owner'}});
  await manage({...familySaveArgs,confirm:false},400);
  const familySaved=await manage(familySaveArgs);
  assert.equal(familySaved.revision,1);
  await manage({action:'family-list',library},403,{principal:{kind:'test-non-owner'}});
  const familyList=await call('template_family_list');
  assert(familyList.families.some(x=>x.id===familySaved.id&&!x.stale));
  const familyDetail=await call('template_family_detail',{id:familySaved.id});
  assert.equal(familyDetail.stale,false);assert.equal(familyDetail.sections[0].required,true);
  assert(familyDetail.hints.some(x=>x.label==='主送机关'&&x.evidence===false));
  const familyOutputArgs={id:familyA.id,sha256:familyA.sha256,version:1,mode:'copy',familyId:familySaved.id,familyRevision:1};
  const familyOutput=await call('template_generate',familyOutputArgs);
  assert.equal(familyOutput.family_check.status,'pass');
  assert.equal(familyOutput.template_family.id,familySaved.id);
  const familyQuality=JSON.parse(await readFile(familyOutput.quality_path,'utf8'));
  assert.equal(familyQuality.family_check.status,'pass');
  assert.equal(familyQuality.template_family.revision,1);
  await expectToolError('template_generate',{...familyOutputArgs,familyRevision:2},'修订号已变化');
  await expectToolError('template_generate',{...familyOutputArgs,id:derivedItem.id,sha256:derivedItem.sha256,version:1},'不属于该模板族');
  const changedFamilyB=await manage({action:'publish',library,id:familyB.id,expectedVersion:1,
    meta:{name:'family-b.md',category:'研发'},data:Buffer.from('# 三、项目概况\n\n项目背景更新\n').toString('base64')});
  assert.equal(changedFamilyB.version,2);
  const staleFamily=await call('template_family_detail',{id:familySaved.id});
  assert.equal(staleFamily.stale,true,'M4 family must become stale when a pinned source version changes');
  await expectToolError('template_generate',familyOutputArgs,'来源版本已变化');
  console.log('M4 REAL HARNESS '+version+': family analysis, owner-only review/save, generation quality checks, revision/member guards and stale-source detection passed.');

  console.log('REAL HARNESS '+version+': local TGZ CLI offline add, actual compatibility evaluator, actual Cordis plugin mount and native tool dispatch passed.');

}finally{
  if(ctx)await ctx.fiber.dispose();
  await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
