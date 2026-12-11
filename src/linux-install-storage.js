// Package storage and business template/output storage are independent.
// Never chmod/chown existing user directories; use a stable private fallback.
import {mkdir,realpath,lstat} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {getDefaultPaths} from './paths.js';
const absent=e=>e?.code==='ENOENT';
async function canonical(p){try{return await realpath(p);}catch(e){if(absent(e))return resolve(p);throw e;}}
export async function installStorageCandidates(){
 const primary=join(await canonical(dirname(getDefaultPaths().root)),'DSH-Template-Center-Install');
 const fallback=join(await canonical(homedir()),'.dsh-template-center-install');
 return [...new Set([primary,fallback])];
}
export async function ownedDirectory(p,{create=true}={}){
 if(create)await mkdir(p,{recursive:true,mode:0o700});
 const s=await lstat(p),actual=await realpath(p);
 if(actual!==p||!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o022)!==0)throw Error('Unsafe install storage: '+p+' (uid='+s.uid+', gid='+s.gid+', mode='+((s.mode&0o777).toString(8))+', actual='+actual+')');
 return actual;
}
export async function ensureInstallStorage(version){
 if(typeof version!=='string'||!/^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version))throw Error('Invalid install storage version');
 const failures=[];
 for(const candidate of await installStorageCandidates()){
  try{
   // Canonicalize the storage parent separately; the dedicated root itself
   // must not be a link or be writable by other users.
   await mkdir(dirname(candidate),{recursive:true,mode:0o700});
   await ownedDirectory(dirname(candidate),{create:false});
   const root=await ownedDirectory(candidate),versions=await ownedDirectory(join(root,'versions')),versionDir=await ownedDirectory(join(versions,version));
   return {root,versions,versionDir,usedFallback:failures.length>0,failures};
  }catch(e){failures.push(String(e.message??e));}
 }
 throw Error('No safe dedicated install storage: '+failures.join('; '));
}
