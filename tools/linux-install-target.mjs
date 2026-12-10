// Read-only discovery of possible *existing* Linux DSH launchers.
// No install, no scanning arbitrary filesystem trees, no execution of candidates.
import {readdir,stat,access,realpath,readFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve,isAbsolute,dirname,relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import {profilePath,localTar} from './repair-profile-source.mjs';
import {isSupportedHarness} from './compatibility.mjs';
const safePath=p=>typeof p==='string'&&isAbsolute(p)&&! /[\x00-\x1f\x7f]/.test(p);
async function dirs(p){
 try{return (await readdir(p,{withFileTypes:true})).filter(x=>x.isDirectory()||x.isSymbolicLink()).map(x=>x.name).sort().slice(0,128);}catch{return [];}
}
async function file(p,execute=false){
 if(!safePath(p))return false;
 try{if(!(await stat(p)).isFile())return false;await access(p,execute?constants.X_OK:constants.R_OK);return true;}catch{return false;}
}
export async function listProfiles(env=process.env){
 const root=dirname(profilePath('web',env)),out=[];
 for(const name of await dirs(root)){
  if(!/^[A-Za-z0-9_-]+$/.test(name)||['desktop','node_modules'].includes(name))continue;
  if(await file(join(root,name,'package.json')))out.push(name);
 }
 return out;
}
export async function listLaunchers(env=process.env,{home=homedir(),system=true,proc=true}={}){
 const candidates=[];
 const add=p=>{if(safePath(p))candidates.push(p);};
 const under=p=>{if(safePath(p)){add(join(p,'bin','dsh'));add(join(p,'resources','runtime','cli','bin','dsh'));add(join(p,'runtime','cli','bin','dsh'));add(join(p,'node_modules','.bin','dsh'));}};
 add(join(home,'.local','bin','dsh'));
 add(join(home,'.local','share','pnpm','dsh'));
 add(join(home,'.npm-global','bin','dsh'));
 add(join(home,'.npm','bin','dsh'));
 add(join(home,'.volta','bin','dsh'));
 for(const p of [env.PNPM_HOME,env.VOLTA_HOME,env.npm_config_prefix,env.NPM_CONFIG_PREFIX,env.FNM_MULTISHELL_PATH]){
  if(safePath(p)){add(join(p,'dsh'));under(p);}
 }
 for(const root of [env.NVM_DIR,join(home,'.nvm')])if(safePath(root)){
  const versions=join(root,'versions','node');
  for(const name of await dirs(versions))if(/^v\d+\.\d+\.\d+$/.test(name))add(join(versions,name,'bin','dsh'));
 }
 for(const root of [join(home,'.local','share','fnm','node-versions'),join(home,'.fnm','node-versions')]){
  for(const name of await dirs(root))if(/^v\d+\.\d+\.\d+$/.test(name))add(join(root,name,'installation','bin','dsh'));
 }
 const selectedHome=dirname(dirname(profilePath('web',env)));
 under(selectedHome);
 for(const root of [join(home,'Applications'),join(home,'.local','share'),join(home,'.local','opt'),...(system?['/opt','/usr/lib','/usr/local/lib','/usr/local/share']:[])]){
  for(const name of await dirs(root))if(/deepseek|harness|^dsh(?:[-_ ]|$)/i.test(name))under(join(root,name));
 }
 if(system){
  add('/usr/local/bin/dsh');add('/usr/bin/dsh');add('/bin/dsh');
  add('/usr/local/lib/node_modules/@deepseek-ai/dsh/lib/bin.js');
  add('/usr/lib/node_modules/@deepseek-ai/dsh/lib/bin.js');
 }
 // If the actual web Host is running, find its explicitly named CLI entry
 // from same-user process argv. Never print argv, env, tokens or other args.
 if(proc){
  let names=[];try{names=(await readdir('/proc')).filter(x=>/^\d+$/.test(x)).slice(0,4096);}catch{}
  for(const pid of names){
   const folder=join('/proc',pid);
   try{
    if((await stat(folder)).uid!==process.getuid())continue;
    const args=(await readFile(join(folder,'cmdline'))).toString('utf8').split('\0').slice(0,64);
    for(const arg of args){
     if(!safePath(arg))continue;
     if(/\/node_modules\/@deepseek-ai\/dsh\/lib\/bin\.js$/.test(arg)){
      add(join(dirname(dirname(dirname(dirname(arg)))),'.bin','dsh'));add(arg);
     }else if(/\/(?:bin\/dsh|resources\/runtime\/cli\/bin\/dsh)$/.test(arg))add(arg);
    }
    const exe=await realpath(join(folder,'exe'));if(safePath(exe)&&/\/(?:bin\/node|bin\/dsh)$/.test(exe))add(join(dirname(exe),'dsh'));
   }catch{}
  }
 }
 const result=[],seen=new Set();
 for(const candidate of candidates){
  if(!await file(candidate,true)&&!(await isDshJs(candidate)))continue;
  let canonical;try{canonical=await realpath(candidate);}catch{continue;}
  if(seen.has(canonical))continue;seen.add(canonical);result.push(candidate);
 }
 return result;
}
export async function isDshJs(p){
 if(!safePath(p)||! /\/node_modules\/@deepseek-ai\/dsh\/lib\/bin\.js$/.test(p)||!await file(p))return false;
 try{const pkg=JSON.parse(await readFile(join(dirname(p),'..','package.json'),'utf8'));return pkg.name==='@deepseek-ai/dsh'&&isSupportedHarness(pkg.version);}catch{return false;}
}
export async function verifyInstalled(profile,kitDir){
 const dir=profilePath(profile);
 const expected=JSON.parse(await readFile(join(kitDir,'package.json'),'utf8'));
 const installed=JSON.parse(await readFile(join(dir,'node_modules','dsh-template-center','package.json'),'utf8'));
 const profileManifest=JSON.parse(await readFile(join(dir,'package.json'),'utf8').then(s=>s.replace(/^\uFEFF/,'')));
 const dep=localTar(profileManifest.dependencies?.['dsh-template-center'],dir);
 const wanted=await realpath(join(kitDir,'plugin.tgz'));
 if(!dep||await realpath(dep)!==wanted)throw Error('Installed source is not this kit: '+(dep??'missing'));
 if(installed.name!==expected.name||installed.version!==expected.version||installed.engines?.dsh!==expected.engines?.dsh)throw Error('Installed version or compatibility does not match this kit: '+installed.version);
 const lock=await readFile(join(dir,'pnpm-lock.yaml'),'utf8');
 const rel=relative(dir,wanted);
 if(!lock.includes('dsh-template-center')||(!lock.includes('file:'+wanted)&&!lock.includes('file:'+rel)))throw Error('Host lockfile does not contain current template-center source');
 return {profile:dir,source:wanted,version:installed.version};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const [action,...args]=process.argv.slice(2);
  if(action==='profiles')for(const p of await listProfiles())console.log(p);
  else if(action==='launchers')for(const p of await listLaunchers())console.log(p);
  else if(action==='js') {if(!await isDshJs(args[0]))throw Error('Not a compatible installed @deepseek-ai/dsh CLI entry');}
  else if(action==='profile-path')console.log(profilePath(args[0]));
  else if(action==='verify-installed')console.log('Installation verified: '+JSON.stringify(await verifyInstalled(args[0],args[1])));
  else throw Error('Unknown installer target query');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
