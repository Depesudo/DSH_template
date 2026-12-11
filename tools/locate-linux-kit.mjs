import {lstat,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {installStorageCandidates} from '../src/linux-install-storage.js';
import {getDefaultPaths} from '../src/paths.js';
try{
 const [version,kind]=process.argv.slice(2);
 if(!/^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version??'')||!['self-contained','preinstalled-preview'].includes(kind))throw Error('Invalid retained kit selection');
 for(const root of [...await installStorageCandidates(),getDefaultPaths().root]){
  const candidate=join(root,'versions',version,kind);
  try{const st=await lstat(candidate);if(!st.isDirectory()||await realpath(candidate)!==candidate)throw Error('Unsafe retained kit directory: '+candidate);console.log(candidate);process.exit(0);}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 throw Error('Retained version not found');
}catch(e){console.error(e.message);process.exitCode=1;}
