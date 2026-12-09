import {spawn} from 'node:child_process';
import {isAbsolute} from 'node:path';
import {access} from 'node:fs/promises';
import {constants} from 'node:fs';
import {roots} from './core.js';

import {resolvePython} from './runtime.js';
export async function probePython(executable) {
  if(typeof executable!=='string'||!isAbsolute(executable)) return {ready:false,reason:'Python 3.10+ executable absolute path required'};
  try { await access(executable,constants.X_OK); await access(new URL('./office.py',import.meta.url)); } catch { return {ready:false,reason:'Python executable or Office renderer not accessible'}; }
  return new Promise(resolve=>{
    const child=spawn(executable,['-I','-B','-c','import sys, zipfile, zlib, xml.dom.minidom; assert sys.version_info >= (3,10); print("%d.%d.%d" % sys.version_info[:3])'],{shell:false,windowsHide:true,stdio:['ignore','pipe','ignore']});
    let text='',done=false;
    const finish=result=>{if(done)return;done=true;clearTimeout(timer);resolve(result);};
    const timer=setTimeout(()=>{child.kill();finish({ready:false,reason:'Python probe timed out'});},5000);
    child.stdout.on('data',b=>{if(text.length<100)text+=b.toString('utf8');});
    child.on('error',()=>finish({ready:false,reason:'Python could not start'}));
    child.on('close',code=>finish(code===0&&/^3\.\d+\.\d+\s*$/.test(text)?{ready:true,version:text.trim()}:{ready:false,reason:'Python 3.10+ or required standard library missing'}));
  });
}
export async function health(config={}) {
  let storage;
  try{const dirs=await roots(config);storage={ready:true,template_dir:dirs.source,output_dir:dirs.output};}catch(e){storage={ready:false,reason:e?.message??'Template and output directories are unavailable'};}
  const runtime=resolvePython(config);
  const python={...await probePython(runtime.executable),source:runtime.source};
  return {storage,python,core_ready:storage.ready,office_ready:storage.ready&&python.ready,network_required:false,notes:['Plugin tools use local files and local Python only. DSH and the selected model are separate prerequisites.','PDF copy only.']};
}
