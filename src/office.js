import {spawn} from 'node:child_process';
import {resolvePython} from './runtime.js';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./office.py',import.meta.url));
export const officeFormats=new Set(['docx','xlsx','pptx']);
export async function office(config,format,bytes,values,{analysis=false,bindings,fieldTypes,returnReport=false,edits}={}){
 if(edits!==undefined&&(format!=='docx'||!Array.isArray(edits)||!edits.length||edits.length>80||values!==undefined||analysis||bindings||fieldTypes||!returnReport))throw Error('文档派生请求无效');
 if(returnReport&&((values===undefined&&edits===undefined)||analysis))throw Error('质量报告仅用于文档生成');
 if(values!==undefined&&(!values||typeof values!=='object'||Array.isArray(values)||Object.entries(values).some(([k,v])=>typeof v!=='string'||v.length>(fieldTypes?.[k]==='pptx_image'?1400000:100000))))throw Error('字段必须为字符串对象');
 const runtime=await resolvePython(config),{executable}=runtime;
 if(!runtime.ready)throw Error('Python 3 本地渲染器不可用：'+runtime.reason);
 const header=Buffer.from(JSON.stringify({format,...(values===undefined?{}:{values}),...(analysis?{analysis:true}:{}),...(bindings?{bindings}:{}),...(fieldTypes?{fieldTypes}:{}),...(returnReport?{quality:true}:{}),...(edits!==undefined?{edits}:{})})+'\n');if(header.length>5*1024*1024)throw Error('字段数据过大');
 return new Promise((resolve,reject)=>{const child=spawn(executable,['-I','-B',script],{shell:false,windowsHide:true,stdio:['pipe','pipe','pipe']});let chunks=[],size=0,err='',done=false;
 const finish=(e,v)=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(v);};
 const timer=setTimeout(()=>{child.kill();finish(Error('Office 渲染超时'));},30000);
 child.on('error',()=>finish(Error('无法启动 Python 3，请核对插件配置')));child.stdin.on('error',()=>{});
 child.stdout.on('data',b=>{size+=b.length;if(size>25*1024*1024+(returnReport?128*1024+4:0)){child.kill();finish(Error('Office 输出超限'));}else chunks.push(b);});child.stderr.on('data',b=>{if(err.length<1000)err+=b.toString('utf8').slice(0,1000);});
 child.on('close',code=>{if(code!==0)return finish(Error('Office 处理失败: '+err.slice(0,500)));try{const out=Buffer.concat(chunks);if(returnReport){if(out.length<5)throw Error('Missing quality header');const n=out.readUInt32BE(0);if(n<2||n>128*1024||out.length<=4+n||out.length-4-n>25*1024*1024)throw Error('Invalid quality header');const report=JSON.parse(out.subarray(4,4+n).toString('utf8'));if(report?.kind!=='ooxml'||report.status!=='structural_pass'||report.field_count!==(edits!==undefined?edits.length:Object.keys(values).length)||edits!==undefined&&(report.derive!==true||report.protected_markup_preserved!==true))throw Error('Invalid quality result');finish(null,{bytes:out.subarray(4+n),report});}else finish(null,values===undefined?JSON.parse(out.toString('utf8')):out);}catch{finish(Error('Office 返回格式异常'));}});child.stdin.end(Buffer.concat([header,bytes]));});
}
