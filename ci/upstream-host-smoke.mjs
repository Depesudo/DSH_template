// Real published Harness components, isolated profile, no model, no mock tool registry.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,delimiter} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {harnessRange,harnessVersions} from '../tools/compatibility.mjs';
const [hostArg,kitArg,version]=process.argv.slice(2);
assert(harnessVersions.includes(version),'Unexpected matrix version');
const host=resolve(hostArg),kit=resolve(kitArg);
const req=createRequire(join(host,'package.json'));
const load=async name=>import(pathToFileURL(req.resolve(name)).href);
const cli=join(host,'node_modules','@deepseek-ai','dsh','lib','bin.js');
const hostPkg=JSON.parse(await readFile(join(host,'node_modules','@deepseek-ai','dsh','package.json'),'utf8'));
assert.equal(hostPkg.version,version);
const {getDshRuntimeVersion,evaluatePluginCompatibility}=await load('@deepseek-ai/dsh-app-boot');
assert.equal(getDshRuntimeVersion(),version);
const dir=await mkdtemp(join(tmpdir(),'dsh-template-real-host-'));
const home=join(dir,'home'),profile='template-compat',profileDir=join(home,'profiles',profile),store=join(dir,'empty-store');
const localNode=join(kit,'runtime','node');
const env={...process.env,DSH_HOME:home,npm_config_offline:'true',npm_config_registry:'http://127.0.0.1:9/',npm_config_fetch_retries:'0',npm_config_audit:'false',npm_config_fund:'false',npm_config_store_dir:store,npm_config_cache:join(dir,'empty-cache'),COREPACK_ENABLE_NETWORK:'0',CI:'true'};
if(process.platform==='win32'){
  const oldPath=Object.entries(process.env).find(([k])=>k.toLowerCase()==='path')?.[1]??'';
  for(const key of Object.keys(env))if(key.toLowerCase()==='path')delete env[key];
  env.Path=localNode+delimiter+oldPath;
}
function cliRun(args){
  const p=spawnSync(process.execPath,[cli,...args],{cwd:dir,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024,windowsHide:true});
  if(p.error||p.status!==0)throw Error('Real CLI failed: '+args.join(' ')+'\n'+(p.error?.message??'')+'\n'+p.stdout+'\n'+p.stderr);
  console.log(p.stdout.trim());if(p.stderr)console.log(p.stderr.trim());
  return p.stdout.trim();
}
let ctx;
try{
  // Empty explicit profile avoids unrelated bundled/default profile deps.
  await mkdir(profileDir,{recursive:true});
  await writeFile(join(profileDir,'package.json'),JSON.stringify({name:'template-compat-fixture',version:'1.0.0',private:true}));
  await writeFile(join(profileDir,'cordis.patch.yml'),'[]\n');
  assert.equal(cliRun(['--version']),version);
  cliRun(['plugin','--profile',profile,'add',join(kit,'plugin.tgz'),'--offline','--ignore-scripts','--store-dir',store]);
  const installed=join(profileDir,'node_modules','dsh-template-center');
  const pkg=JSON.parse(await readFile(join(installed,'package.json'),'utf8'));
  assert.equal(pkg.engines.dsh,harnessRange);
  assert.equal(evaluatePluginCompatibility(pkg,{},version),undefined,'Actual host compatibility check denied the plugin');
  const denied=evaluatePluginCompatibility({...pkg,engines:{...pkg.engines,dsh:'0.0.0'}},{},version);
  assert(denied&&!denied.exempted,'Actual host must reject an incompatible manifest');
  const loaded=await import(pathToFileURL(join(installed,'index.js')).href);
  const {Context}=await load('@deepseek-ai/cordis');
  ctx=new Context();
  if(version==='0.2.3-alpha.3')await ctx.plugin((await load('@deepseek-ai/dsh-session-projection')).default);
  await ctx.plugin((await load('@deepseek-ai/dsh-system-prompt')).default);
  await ctx.plugin((await load('@deepseek-ai/dsh-tools')).default);
  const native=await load(version==='0.2.3-alpha.3'?'@deepseek-ai/dsh-tool-registry-native':'@deepseek-ai/dsh-tool-executor-native');
  await ctx.plugin(native);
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
  const health=await call('template_health');
  assert.equal(health.core_ready,true);assert.equal(health.office_ready,true);assert.equal(health.python.source,'bundled');
  const {templates}=await call('template_search',{query:'hello'});assert.equal(templates.length,1);
  const detail=await call('template_detail',{id:templates[0].id});assert.deepEqual(detail.fields,['topic']);
  const output=await call('template_generate',{id:detail.id,sha256:detail.sha256,values:{topic:'REAL_HARNESS_OK'}});
  assert.equal(await readFile(output.path,'utf8'),'REAL_HARNESS_OK');
  console.log('REAL HARNESS '+version+': local TGZ CLI offline add, actual compatibility evaluator, actual Cordis plugin mount and native tool dispatch passed.');
}finally{
  if(ctx)await ctx.fiber.dispose();
  await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
