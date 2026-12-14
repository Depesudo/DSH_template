import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolvePython} from './runtime.js';
const exec=promisify(execFile),script=fileURLToPath(new URL('./layout_correct.py',import.meta.url));
const MAX=10*1024*1024;
export async function layoutCorrection(config,bytes,policy){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX)throw Error('受控修正仅支持10MiB以内的 DOCX');
 const python=await resolvePython(config);if(!python.ready)throw Error('本地 Python 不可用：'+python.reason);
 const work=await mkdtemp(join(tmpdir(),'dsh-layout-correct-'));
 try{
  const input=join(work,'source.docx'),output=join(work,policy===undefined?'preview.json':'corrected.docx'),report=join(work,'report.json');
  await writeFile(input,bytes,{flag:'wx',mode:0o600});
  const args=['-I','-B',script,policy===undefined?'preview':'correct','--input',input,'--output',output];
  if(policy!==undefined){
   const json=JSON.stringify(policy);if(Buffer.byteLength(json)>1024*1024)throw Error('修正规则超出1MiB');
   const policyPath=join(work,'policy.json');await writeFile(policyPath,json,{flag:'wx',mode:0o600});
   args.push('--policy',policyPath,'--report',report);
  }
  await exec(python.executable,args,{cwd:work,timeout:45000,maxBuffer:65536,windowsHide:true});
  const size=(await stat(output)).size;if(!size||size>MAX)throw Error('受控修正输出超限');
  if(policy===undefined)return JSON.parse(await readFile(output,'utf8'));
  return {bytes:await readFile(output),report:JSON.parse(await readFile(report,'utf8'))};
 }catch(e){throw Error('受控版式修正失败：'+String(e.stderr??e.message??e).slice(-500));}
 finally{await rm(work,{recursive:true,force:true});}
}
