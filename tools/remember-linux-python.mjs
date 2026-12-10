// Optional preference for the original Linux CLI flow. No kit copy or host config edit.
import {mkdir,lstat,realpath,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {getDefaultPaths} from '../src/paths.js';
import {probePython} from '../src/runtime.js';
import {recordLinuxPythonSelection} from '../src/linux-python-selection.js';
async function safeDirectory(p,create=false){
 if(create)await mkdir(p,{mode:0o700,recursive:true});
 const st=await lstat(p);
 if(!st.isDirectory()||await realpath(p)!==p||st.uid!==process.getuid()||(st.mode&0o022)!==0)
  throw Error('Python preference requires an owned canonical directory: '+p);
}
try{
 if(process.platform!=='linux')throw Error('Linux preference only');
 const executable=process.argv[2],probe=await probePython(executable);
 if(!probe.ready)throw Error(probe.reason);
 const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
 if(!/^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pkg.version))throw Error('Invalid package version');
 const root=resolve(getDefaultPaths().root);
 await safeDirectory(root);
 const versions=join(root,'versions'),version=join(versions,pkg.version);
 await safeDirectory(versions,true);await safeDirectory(version,true);
 await recordLinuxPythonSelection(pkg.version,executable,root);
 console.log('Saved optional Python preference: '+executable);
}catch(e){console.error(e.message);process.exitCode=1;}
