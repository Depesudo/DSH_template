// Administrator-only bridge. No model tool, no caller-supplied executable/path.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolvePython} from './runtime.js';
const exec=promisify(execFile),script=fileURLToPath(new URL('./pdf_skeleton.py',import.meta.url));
const current=v=>typeof v?.get==='function'?v.get():v;
export async function pdfSkeleton(config,bytes,review){
 const tool=current(config.pdfTextPath);
 if(typeof tool!=='string'||!isAbsolute(tool))throw Error('请管理员先配置可信 pdftotext 绝对路径');
 const exe=await realpath(tool);
 if(!(await stat(exe)).isFile())throw Error('PDF 解析工具不可用');
 const python=await resolvePython(config);if(!python.ready)throw Error('本地 Python 不可用');
 if(!Buffer.isBuffer(bytes)||bytes.length>25*1024*1024||!bytes.length)throw Error('PDF 大小无效');
 const work=await mkdtemp(join(tmpdir(),'dsh-pdf-skeleton-'));
 try{
  const pdf=join(work,'source.pdf'),out=join(work,review===undefined?'preview.json':'skeleton.docx');
  await writeFile(pdf,bytes,{flag:'wx',mode:0o600});
  const args=['-I','-B',script,review===undefined?'preview':'generate','--pdf',pdf,'--pdftotext',exe,'--output',out];
  const cairo=current(config.pdfCairoPath);if(cairo){if(typeof cairo!=='string'||!isAbsolute(cairo))throw Error('pdftocairo 必须是已批准的绝对路径');args.push('--pdftocairo',await realpath(cairo));}
  const fonts=current(config.pdfFontsPath);if(fonts){if(typeof fonts!=='string'||!isAbsolute(fonts))throw Error('pdffonts 必须是已批准的绝对路径');args.push('--pdffonts',await realpath(fonts));}
  if(review!==undefined){const data=JSON.stringify(review);if(Buffer.byteLength(data)>1024*1024)throw Error('审核数据超限');const path=join(work,'review.json');await writeFile(path,data,{flag:'wx',mode:0o600});args.push('--review',path);}
  await exec(python.executable,args,{cwd:work,timeout:85000,maxBuffer:65536,windowsHide:true});
  const size=(await stat(out)).size;if(!size||size>8*1024*1024)throw Error('PDF 骨架输出超限');
  const result=await readFile(out);
  return review===undefined?JSON.parse(result.toString('utf8')):result;
 }catch(e){throw Error('PDF 骨架处理失败：'+String(e.stderr??e.message??e).slice(-350));}
 finally{await rm(work,{recursive:true,force:true});}
}
