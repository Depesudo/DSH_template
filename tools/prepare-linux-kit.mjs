// Target Linux only. All installed data stays in per-user directories.
import {mkdir,realpath,lstat,cp,mkdtemp,rm,readFile} from 'node:fs/promises';
import {join,resolve,isAbsolute} from 'node:path';
import {getDefaultPaths} from '../src/paths.js';
import {verifyKit} from './verify-kit.mjs';
import {relocateKit} from './relocate-kit.mjs';
import {recordLinuxPythonSelection} from '../src/linux-python-selection.js';
async function directory(p){await mkdir(p,{recursive:true,mode:0o700});const actual=await realpath(p),s=await lstat(p);if(actual!==p||!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o022)!==0)throw Error('Directory must be a private owned canonical directory: '+p);return actual;}
let stage;
try{
 if(process.platform!=='linux')throw Error('Linux preparation only');
 const [kit,python]=process.argv.slice(2);
 if(!kit||python&&!isAbsolute(python))throw Error('Invalid kit or Python path');
 const source=await realpath(kit),opts=python?{pythonPath:python}:{};
 const {manifest}=await verifyKit(source,opts);
 const paths=getDefaultPaths(),root=await directory(resolve(paths.root)),versions=await directory(join(root,'versions')),versionDir=await directory(join(versions,manifest.version)),dest=join(versionDir,manifest.kind);
 if(!['self-contained','preinstalled-preview'].includes(manifest.kind))throw Error('Unsupported Linux kit kind');
 if(source!==dest&&(source.startsWith(dest+'/')||dest.startsWith(source+'/')))throw Error('Transfer and persistent kit directories must not overlap');
 const lock=join(versions,'.prepare-lock');await mkdir(lock);
 try{
  let exists=false;try{await lstat(dest);exists=true;}catch(e){if(e.code!=='ENOENT')throw e;}
  if(exists){
   if(await realpath(dest)!==dest)throw Error('Persistent version directory must not be a link');
   const old=await verifyKit(dest,opts);
   if(JSON.stringify(Object.entries(old.manifest.files).sort())!==JSON.stringify(Object.entries(manifest.files).sort()))throw Error('Same version has different content; retain existing kit and use a new version');
  }else{
   stage=await mkdtemp(join(versions,'.stage-'));
   await cp(source,join(stage,'kit'),{recursive:true,force:false,errorOnExist:true});
   await verifyKit(join(stage,'kit'),opts);
   await relocateKit(join(stage,'kit'),dest);
   await verifyKit(dest,opts);
  }
  await directory(join(root,'templates'));await directory(join(root,'output'));
  if(manifest.kind==='preinstalled-preview'&&python)await recordLinuxPythonSelection(manifest.version,python,root);
  console.log(join(dest,'plugin.tgz'));
 }finally{await rm(lock,{recursive:true,force:true});}
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(stage)await rm(stage,{recursive:true,force:true});}
