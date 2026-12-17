import {fileURLToPath} from 'node:url';
import {existsSync,constants} from 'node:fs';
import {access,realpath,stat,readFile} from 'node:fs/promises';
import {isAbsolute,dirname,join} from 'node:path';
import {spawn} from 'node:child_process';
import {readLinuxPythonSelection} from './linux-python-selection.js';
const current=v=>typeof v?.get==='function'?v.get():v;
const root=fileURLToPath(new URL('../',import.meta.url));
const marker=join(root,'runtime','bundled.json');
const candidates=['/usr/bin/python3','/usr/bin/python3.14','/usr/bin/python3.13','/usr/bin/python3.12','/usr/bin/python3.11','/usr/bin/python3.10','/usr/local/bin/python3','/usr/local/bin/python3.14','/usr/local/bin/python3.13','/usr/local/bin/python3.12','/usr/local/bin/python3.11','/usr/local/bin/python3.10'];
// Autodetection does not execute arbitrary PATH or user-writable interpreters.
export async function trustedSystemPython(path){
 try{
  if(!isAbsolute(path))return;
  const canonical=await realpath(path);
  if(!/^\/usr\/(?:local\/)?bin\/python3(?:\.\d+)?$/.test(canonical))return;
  for(let p=canonical;;p=dirname(p)){
   const st=await stat(p);
   if(st.uid!==0||(st.mode&0o022)!==0||(p===canonical?!st.isFile():!st.isDirectory()))return;
   if(p==='/')break;
  }
  await access(canonical,constants.X_OK);return canonical;
 }catch{return;}
}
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

export async function selectSystemPython({paths=candidates,trust=trustedSystemPython,probe=probePython}={}){
 const seen=new Set();
 for(const path of paths){
  const executable=await trust(path);
  if(!executable||seen.has(executable))continue;
  seen.add(executable);
  const result=await probe(executable);
  if(result.ready)return {executable,source:'system',...result};
 }
 return {source:'missing',ready:false,reason:'No trusted Python 3.10+ found in system directories; configure an absolute executable path or use the complete offline kit'};
}
// Bundled marker is authoritative: a damaged or incompatible package is never silently downgraded.
// An explicit nonempty path is also authoritative; failed configuration gets a concrete error.
export async function resolvePython(config={}){
 if(existsSync(marker)){
  try{
   const m=JSON.parse(await readFile(marker,'utf8'));
   if(m.platform!==process.platform||m.arch!==process.arch||!(process.platform==='linux'&&['x64','arm64'].includes(process.arch)||process.platform==='win32'&&process.arch==='x64'))return {source:'bundled-incompatible',ready:false,reason:'Bundled runtime OS/architecture mismatch'};
   const executable=join(root,'runtime','python',...(process.platform==='win32'?['python.exe']:['bin','python3']));
   const result=await probePython(executable);
   if(result.ready&&result.version!==m.python)return {executable,source:'bundled',ready:false,reason:'Bundled Python version mismatch'};
   return {executable,source:'bundled',...result};
  }catch{return {source:'bundled',ready:false,reason:'Bundled runtime metadata invalid'};}
 }
 const explicit=current(config.pythonPath);
 if(typeof explicit==='string'&&explicit.trim()!==''){
  const executable=explicit.trim();
  return {executable,source:'configured',...await probePython(executable)};
 }
 if(process.platform==='linux'){
  try{
   const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
   const executable=await readLinuxPythonSelection(version);
   if(executable)return {executable,source:'installer',...await probePython(executable)};
  }catch(e){return {source:'installer',ready:false,reason:'Saved Python selection invalid: '+String(e.message??e).slice(0,200)};}
  return selectSystemPython();
 }
 return {source:'missing',ready:false,reason:'Configure an absolute Python 3.10+ path or use the complete offline kit'};
}
