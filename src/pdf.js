// PDF work uses a time-limited isolated worker. The loose admin can still
// list and copy templates without loading npm dependencies.
import {Worker} from 'node:worker_threads';
import {readFile,lstat,realpath} from 'node:fs/promises';
import {isAbsolute,extname} from 'node:path';
const max=25*1024*1024;
import {documentTool} from './document-tools.js';
async function fontBytes(config){
 const path=(await documentTool(config,'pdfFontPath',false))?.path;
 if(!path)return undefined;
 if(typeof path!=='string'||!isAbsolute(path)||!['.ttf','.otf'].includes(extname(path).toLowerCase()))throw Error('PDF 字体须为管理员确认的 TTF/OTF 绝对路径');
 const canonical=await realpath(path),st=await lstat(canonical);
 if(!st.isFile()||st.size<12||st.size>20*1024*1024)throw Error('PDF 字体文件大小或类型无效');
 const bytes=await readFile(canonical);if(bytes.length!==st.size)throw Error('PDF 字体文件已变化');
 return bytes;
}
function run(mode,bytes,options={}){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>max)throw Error('PDF 文件大小无效');
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./pdf-worker.js',import.meta.url),{workerData:{mode,bytes,...options},resourceLimits:{maxOldGenerationSizeMb:192,maxYoungGenerationSizeMb:32,stackSizeMb:4},execArgv:[]});
  let done=false;const finish=(err,val)=>{if(done)return;done=true;clearTimeout(timer);void worker.terminate();err?reject(err):resolve(val);};
  const timer=setTimeout(()=>finish(Error('PDF 处理超时')),30000);
  worker.once('error',e=>finish(Error('PDF 处理失败：'+String(e?.message??e).slice(0,300))));
  worker.once('exit',code=>finish(Error('PDF 处理进程异常退出：'+code)));
  worker.once('message',m=>m?.ok?finish(null,m.result):finish(Error('PDF 处理失败：'+String(m?.error??'未知错误').slice(0,300))));
 });
}
export async function analyzePdf(bytes){
 try{return await run('analyze',bytes);}catch(e){
  return {fields:[],candidates:[],snippets:[],structure:[],partNames:{},preview_limited:false,warnings:['PDF 只支持原样复制：'+String(e?.message??e).slice(0,200)]};
 }
}
export async function fillPdf(config,bytes,values,bindings,{returnReport=false}={}){
 if(!bindings||!Object.keys(bindings).length)throw Error('PDF 填写必须先在管理页审核并发布表单字段');
 const result=await run('fill',bytes,{values,bindings,font:await fontBytes(config)});
 const output=Buffer.from(result.bytes);
 if(!output.length||output.length>max)throw Error('PDF 生成文件大小无效');
 if(result.report?.kind!=='pdf_acroform'||result.report.status!=='structural_pass'||result.report.field_count!==Object.keys(values).length)throw Error('PDF 质量报告无效');
 return returnReport?{bytes:output,report:result.report}:output;
}
