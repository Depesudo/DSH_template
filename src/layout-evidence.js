import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {resolvePython} from './runtime.js';
import {verifyLayout} from './layout-verify.js';
const exec=promisify(execFile),script=fileURLToPath(new URL('./layout_evidence.py',import.meta.url));
const current=v=>typeof v?.get==='function'?v.get():v;
const hash=b=>createHash('sha256').update(b).digest('hex');
const MAX=10*1024*1024,MAX_JSON=10*1024*1024;
async function approved(config,key,required=true){
 const value=current(config[key]);
 if(!value){if(required)throw Error('请管理员配置 '+key+' 的可信绝对路径');return null;}
 if(typeof value!=='string'||!isAbsolute(value))throw Error(key+' 必须为绝对路径');
 const path=await realpath(value);
 if(!(await stat(path)).isFile())throw Error(key+' 不可用');
 return path;
}
export async function layoutEvidence(config,source,sourceName,output,outputName,policy,options={}){
 if(!Buffer.isBuffer(source)||!Buffer.isBuffer(output)||!source.length||!output.length||source.length>MAX||output.length>MAX)throw Error('版式验证文件须各不超过10MiB');
 const sourceExt=String(sourceName).toLowerCase().split('.').pop(),outputExt=String(outputName).toLowerCase().split('.').pop();
 if(!['pdf','docx'].includes(sourceExt)||sourceExt!==outputExt)throw Error('请选择格式相同的 PDF 或 DOCX 文件');
 const text=await approved(config,'pdfTextPath'),fonts=await approved(config,'pdfFontsPath',false);
 const soffice=sourceExt==='docx'?await approved(config,'sofficePath'):null;
 const cairo=options.includeVisual?await approved(config,'pdfCairoPath',false):null;
 const python=await resolvePython(config);if(!python.ready)throw Error('本地 Python 不可用：'+python.reason);
 const work=await mkdtemp(join(tmpdir(),'dsh-layout-verify-'));
 try{
  const sourcePath=join(work,'source.'+sourceExt),outputPath=join(work,'output.'+outputExt),resultPath=join(work,'evidence.json');
  await writeFile(sourcePath,source,{flag:'wx',mode:0o600});await writeFile(outputPath,output,{flag:'wx',mode:0o600});
  const args=['-I','-B',script,'--source',sourcePath,'--source-name',sourceName,'--output',outputPath,'--output-name',outputName,'--pdftotext',text,'--result',resultPath];
  if(soffice)args.push('--soffice',soffice);
  if(fonts)args.push('--pdffonts',fonts);
  if(cairo)args.push('--pdftocairo',cairo);
  await exec(python.executable,args,{cwd:work,timeout:120000,maxBuffer:65536,windowsHide:true});
  const size=(await stat(resultPath)).size;if(!size||size>MAX_JSON)throw Error('版式证据输出超限');
  const evidence=JSON.parse((await readFile(resultPath,'utf8')));
  if(evidence.source?.source_sha256!==hash(source)||evidence.output?.source_sha256!==hash(output))throw Error('版式证据来源摘要不匹配');
  if(!policy)return evidence;
  return {...evidence,verification:verifyLayout(policy,evidence.source,evidence.output)};
 }catch(e){throw Error('版式验证失败：'+String(e.stderr??e.message??e).slice(-500));}
 finally{await rm(work,{recursive:true,force:true});}
}
