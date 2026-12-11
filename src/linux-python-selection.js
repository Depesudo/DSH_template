// Explicitly approved installer path, scoped to a version and current Linux user.
// Not part of the immutable offline kit and never changes a DSH profile.
import {lstat,realpath,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {isAbsolute,join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {getDefaultPaths} from './paths.js';
import {installStorageCandidates} from './linux-install-storage.js';
const validVersion=v=>typeof v==='string'&&/^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(v);
const validPath=v=>typeof v==='string'&&isAbsolute(v)&&v.length<=2000&&!/[\x00-\x1f\x7f]/.test(v);
function selectionDir(version,root){if(!validVersion(version))throw Error('Invalid version for Python selection');return resolve(root,'versions',version);}
async function checkDirectory(dir){
 const s=await lstat(dir);if(!s.isDirectory()||await realpath(dir)!==dir||s.uid!==process.getuid()||(s.mode&0o022)!==0)throw Error('Unsafe Python selection directory');
}
export async function readLinuxPythonSelection(version,root){
 if(process.platform!=='linux')return null;
 if(root===undefined){
  for(const candidate of [...await installStorageCandidates(),getDefaultPaths().root]){
   const result=await readLinuxPythonSelection(version,candidate);if(result)return result;
  }
  return null;
 }
 const dir=selectionDir(version,root),path=join(dir,'python-selection.json');
 try{
  const s=await lstat(path);
  await checkDirectory(dir);
  if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>4096)throw Error('Unsafe Python selection file');
  const v=JSON.parse(await readFile(path,'utf8'));
  if(v.schema!==1||!validPath(v.executable))throw Error('Invalid Python selection');
  return v.executable;
 }catch(e){if(e.code==='ENOENT')return null;throw e;}
}
export async function recordLinuxPythonSelection(version,executable,root=getDefaultPaths().root){
 if(process.platform!=='linux'||!validPath(executable))throw Error('Invalid explicit Python selection');
 const dir=selectionDir(version,root);await checkDirectory(dir);
 const target=join(dir,'python-selection.json'),tmp=join(dir,'.python-'+randomUUID()+'.tmp');
 try{
  // Replace only a regular, owned selection file (or create it).
  try{await readLinuxPythonSelection(version,root);}catch(e){throw e;}
  await writeFile(tmp,JSON.stringify({schema:1,executable})+'\n',{flag:'wx',mode:0o600});
  await rename(tmp,target);
 }finally{await rm(tmp,{force:true});}
}
