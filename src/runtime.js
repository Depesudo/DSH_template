import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {isAbsolute} from 'node:path';
const current=v=>typeof v?.get==='function'?v.get():v;
// Windows full packages include the interpreter inside the installed package.
// Prefer it to any stale alpha.4 configuration. Never search PATH or download.
export function resolvePython(config={}) {
  const embedded=fileURLToPath(new URL('../runtime/python/python.exe',import.meta.url));
  const marker=fileURLToPath(new URL('../runtime/bundled.json',import.meta.url));
  if(existsSync(marker))return process.platform==='win32'&&process.arch==='x64'?{executable:embedded,source:'bundled'}:{executable:undefined,source:'bundled-incompatible'};
  const explicit=current(config.pythonPath);
  return typeof explicit==='string'&&isAbsolute(explicit)?{executable:explicit,source:'configured'}:{executable:undefined,source:'missing'};
}
