// Optional preference for the original Linux CLI flow. No kit copy or host config edit.
import {mkdir,lstat,realpath,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {ensureInstallStorage} from '../src/linux-install-storage.js';
import {probePython} from '../src/runtime.js';
import {recordLinuxPythonSelection} from '../src/linux-python-selection.js';

try{
 if(process.platform!=='linux')throw Error('Linux preference only');
 const executable=process.argv[2],probe=await probePython(executable);
 if(!probe.ready)throw Error(probe.reason);
 const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
 if(!/^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pkg.version))throw Error('Invalid package version');
 const {root}=await ensureInstallStorage(pkg.version);
 await recordLinuxPythonSelection(pkg.version,executable,root);
 console.log('Saved optional Python preference: '+executable);
}catch(e){console.error(e.message);process.exitCode=1;}
