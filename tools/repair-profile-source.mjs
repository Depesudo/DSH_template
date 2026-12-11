// Offline source rebinding. Only the exact template-center direct dependency
// may be changed. Never copy new bytes over an old-version source path.
import {readFile,lstat,realpath,writeFile,mkdtemp,rename,rm,stat,access,chmod,chown} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,dirname,basename,isAbsolute,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {verifyKit,assertKitPlatform} from './verify-kit.mjs';
import {isSupportedHarness} from './compatibility.mjs';
const NAME='dsh-template-center',root=fileURLToPath(new URL('../',import.meta.url));
const missing=e=>['ENOENT','ENOTDIR'].includes(e?.code);
const map=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function profilePath(name,env=process.env){
 if(typeof name!=='string'||!/^[A-Za-z0-9_-]+$/.test(name)||name==='node_modules')throw Error('Invalid profile name');
 let home=env.DSH_HOME?.trim()?env.DSH_HOME:join(homedir(),'.dsh');
 if(home==='~')home=homedir();else if(/^~[\\/]/.test(home))home=join(homedir(),home.slice(2));
 return resolve(home,'profiles',name);
}
export function localTar(spec,dir){
 if(typeof spec!=='string')return;
 let p=spec;
 if(/^file:\/\//i.test(p)){
  try{p=fileURLToPath(p);}catch{return;}
 }else if(p.startsWith('file:'))p=p.slice(5);
 else if(!isAbsolute(p))return;
 if(!/\.(tgz|tar\.gz)$/i.test(p)||/[\x00-\x1f\x7f]/.test(p))return;
 if(/^~[\\/]/.test(p))p=join(homedir(),p.slice(2));
 return resolve(dir,p);
}
async function regular(path,optional=false){
 let st;
 try{st=await lstat(path);}catch(e){if(optional&&missing(e))return null;throw e;}
 if(!st.isFile()||st.isSymbolicLink()||st.size>64*1024*1024)throw Error('Unsafe or too large profile file: '+path);
 return {bytes:await readFile(path),mode:st.mode&0o777,stat:st};
}
async function sourceState(path){
 try{return (await stat(path)).isFile()?'present':'not-a-file';}catch(e){if(missing(e))return 'missing';return 'unreadable';}
}
export async function planSource(manifest,dir,packagePath){
 if(!map(manifest))throw Error('Invalid profile manifest');
 const sections=['dependencies','devDependencies','optionalDependencies','peerDependencies'];
 for(const k of sections)if(manifest[k]!==undefined&&!map(manifest[k]))throw Error('Invalid profile '+k);
 if(sections.slice(1).some(k=>Object.hasOwn(manifest[k]??{},NAME)))throw Error('Ambiguous template-center dependency outside dependencies; inspect manually');
 const previous=manifest.dependencies?.[NAME],oldPath=localTar(previous,dir);
 const unrelated=[];
 for(const section of sections.slice(0,3))for(const [name,spec] of Object.entries(manifest[section]??{})){
  if(name===NAME)continue;
  const path=localTar(spec,dir);if(!path)continue;
  const state=await sourceState(path);if(state!=='present')unrelated.push({name,section,path,state});
 }
 const spec='file:'+packagePath.split(sep).join('/');
 const state=oldPath?await sourceState(oldPath):null;
 const equal=oldPath&&(process.platform==='win32'?oldPath.toLowerCase()===packagePath.toLowerCase():oldPath===packagePath);
 return {action:oldPath?'install':'add',status:oldPath?(equal?'already-current':'rebind-needed'):(previous===undefined?'absent':'nonlocal'),previous:previous??null,oldPath:oldPath??null,oldState:state,newPath:packagePath,newSpec:spec,unrelated};
}
// Only mutation of a missing source needs our direct-write policy. Ordinary
// reads/add operations use the host's own permissions. Group writers require
// explicit trust; world-writable or foreign-owned state stays host-managed.
async function mutationIssues(dir,filename,lockfile,original,oldLock,trustedGroup){
 if(process.platform==='win32')return [];
 const issues=[],uid=process.getuid(),groups=process.getgroups();
 for(const [path,s,need] of [[dir,await lstat(dir),constants.W_OK|constants.X_OK],[filename,original.stat,constants.R_OK|constants.W_OK],...(oldLock?[[lockfile,oldLock.stat,constants.R_OK]]:[])]){
  const info=path+' (uid='+s.uid+', gid='+s.gid+', mode='+((s.mode&0o777).toString(8))+')';
  if(s.uid!==uid)issues.push(info+' not owned by current uid '+uid);
  else if((s.mode&0o002)!==0)issues.push(info+' writable by other users; use host removal/reinstall');
  else if((s.mode&0o020)!==0&&(!trustedGroup||!groups.includes(s.gid)))issues.push(info+' group writable; explicit trusted group confirmation required');
  try{await access(path,need);}catch{issues.push(info+' current user access denied');}
 }
 return issues;
}
export async function repairProfileSource({kitDir=root,profileDir,hostVersion,apply=false,allowAbsent=false,onlyMissing=false,trustedGroup=false,hostFallback=false}){
 if(!isSupportedHarness(hostVersion))throw Error('Unsupported Harness version; do not bypass compatibility');
 if(!isAbsolute(profileDir)||basename(dirname(resolve(profileDir)))!=='profiles')throw Error('Select the actual absolute DSH profiles/<name> directory');
 const kit=await realpath(kitDir),{manifest:kitManifest}=await verifyKit(kit,{integrityOnly:true});
 const pkg=JSON.parse(await readFile(join(kit,'package.json'),'utf8'));
 assertKitPlatform(kitManifest);
 if(pkg.name!==NAME||pkg.version!==kitManifest.version||pkg.engines?.dsh!==kitManifest.dsh)throw Error('Kit metadata mismatch');
 const packagePath=join(kit,'plugin.tgz');
 let dir;
 try{dir=await realpath(profileDir);}catch(e){if(allowAbsent&&missing(e))return {status:'absent',action:'add',newPath:packagePath};throw e;}
 if(!(await lstat(dir)).isDirectory())throw Error('Profile path is not a directory');
 const filename=join(dir,'package.json'),lockfile=join(dir,'pnpm-lock.yaml'),guard=filename+'.lock';
 const inspect=async()=>{
  const original=await regular(filename,allowAbsent);
  if(!original)return {plan:{status:'absent',action:'add',newPath:packagePath},original:null};
  const document=JSON.parse(original.bytes.toString('utf8').replace(/^\uFEFF/,''));
  const plan=await planSource(document,dir,packagePath);
  return {plan,original,document};
 };
 const initial=await inspect();
 if(!apply)return initial.plan;
 if(initial.plan.unrelated?.length)throw Error('Other local dependencies are missing or unreadable; not changed: '+JSON.stringify(initial.plan.unrelated));
 if(onlyMissing&&initial.plan.status==='rebind-needed'&&initial.plan.oldState==='present')return {...initial.plan,status:'host-add',action:'add'};
 if(initial.plan.status!=='rebind-needed')return initial.plan;
 const beforeLock=await regular(lockfile,true);
 const issues=await mutationIssues(dir,filename,lockfile,initial.original,beforeLock,trustedGroup);
 if(issues.length){
  if(hostFallback)return {...initial.plan,status:'host-maintenance-required',action:'host-remove-add',issues,installed:false};
  throw Error('Direct profile repair is not safe: '+issues.join('; ')+'; use the intended host plugin manager to remove only the stale plugin and install the current TGZ.');
 }
 // Cooperate with the upstream profile manifest lock. No stale-lock removal.
 // The caller must have fully stopped the selected host before applying.
 try{await writeFile(guard,process.pid+'\n',{flag:'wx',mode:0o600});}
 catch(e){if(e.code==='EEXIST')throw Error('Profile is locked; stop the selected host and retry. Do not delete its lock.');throw e;}
 let temp;
 try{
  const {plan,original,document}=await inspect();
  if(plan.unrelated?.length)throw Error('Other local dependencies are missing or unreadable; not changed: '+JSON.stringify(plan.unrelated));
  if(onlyMissing&&plan.status==='rebind-needed'&&plan.oldState==='present')return {...plan,status:'host-add',action:'add'};
  if(plan.status!=='rebind-needed')return plan;
  const oldLock=await regular(lockfile,true);
  const lockedIssues=await mutationIssues(dir,filename,lockfile,original,oldLock,trustedGroup);
  if(lockedIssues.length)throw Error('Profile permission changed; stop without editing: '+lockedIssues.join('; '));
  // Never modify lockfile, patch, node_modules, other plugins, or templates.
  const backup=await mkdtemp(join(dir,'template-source-backup-'));
  await writeFile(join(backup,'package.json'),original.bytes,{mode:0o600,flag:'wx'});
  if(oldLock)await writeFile(join(backup,'pnpm-lock.yaml'),oldLock.bytes,{mode:0o600,flag:'wx'});
  await writeFile(join(backup,'repair.json'),JSON.stringify({schema:1,package:NAME,old:plan.previous,new:plan.newSpec,kitVersion:kitManifest.version},null,2)+'\n',{mode:0o600,flag:'wx'});
  document.dependencies[NAME]=plan.newSpec;
  temp=join(dir,'.template-source-'+randomUUID()+'.tmp');
  await writeFile(temp,JSON.stringify(document,null,2)+'\n',{flag:'wx',mode:process.platform==='win32'?original.mode:0o600});
  if(process.platform!=='win32'){
   const st=await lstat(temp);
   // Preserve group ownership and original mode on our new file, not on any
   // existing host directory. No privilege escalation or global chmod.
   if(st.gid!==original.stat.gid)await chown(temp,process.getuid(),original.stat.gid);
   await chmod(temp,original.mode);
  }
  const now=await regular(filename),currentLock=await regular(lockfile,true);
  const same=(a,b)=>a.bytes.equals(b.bytes)&&a.stat.dev===b.stat.dev&&a.stat.ino===b.stat.ino&&a.stat.uid===b.stat.uid&&a.stat.gid===b.stat.gid&&a.mode===b.mode;
  if(!same(now,original)||Boolean(currentLock)!==Boolean(oldLock)||(oldLock&&!same(oldLock,currentLock)))throw Error('Profile changed while preparing repair; backup retained at '+backup);
  const finalIssues=await mutationIssues(dir,filename,lockfile,now,currentLock,trustedGroup);
  if(finalIssues.length)throw Error('Profile permission changed; backup retained at '+backup+': '+finalIssues.join('; '));
  await rename(temp,filename);temp=undefined;
  return {...plan,status:'rebound',backup,installed:false};
 }finally{if(temp)await rm(temp,{force:true});await rm(guard,{force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const args=process.argv.slice(2);let profileDir,hostVersion,apply=false,actionOnly=false,allowAbsent=false,onlyMissing=false,trustedGroup=false,hostFallback=false;
  while(args.length){const key=args.shift();
   if(key==='--profile-dir'&&!profileDir)profileDir=args.shift();
   else if(key==='--profile'&&!profileDir){profileDir=profilePath(args.shift());allowAbsent=true;}
   else if(key==='--host-version'&&!hostVersion)hostVersion=args.shift();
   else if(key==='--apply')apply=true;
   else if(key==='--action-only')actionOnly=true;
   else if(key==='--only-missing')onlyMissing=true;
   else if(key==='--trusted-group')trustedGroup=true;
   else if(key==='--host-fallback')hostFallback=true;
   else throw Error('Usage: repair-profile-source.mjs --profile-dir ABSOLUTE_PATH --host-version VERSION [--apply]');
  }
  if(!profileDir||!hostVersion||actionOnly&&!apply)throw Error('Explicit profile and supported host version required');
  const result=await repairProfileSource({profileDir,hostVersion,apply,allowAbsent,onlyMissing,trustedGroup,hostFallback});
  const output=JSON.stringify(result,null,2);
  if(actionOnly){if(result.status==='rebound')console.error('Rebound template source; backup: '+result.backup);console.log(result.action);}
  else console.log(output);
  if(result.status==='rebound'&&actionOnly)console.error('Source rebound only. Run the intended host offline installation to update its lockfile and installed package.');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
