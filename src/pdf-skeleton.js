// Administrator-only bridge. No model tool, no caller-supplied executable/path.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolvePython} from './runtime.js';
const exec=promisify(execFile),script=fileURLToPath(new URL('./pdf_skeleton.py',import.meta.url));
import {documentTool} from './document-tools.js';
export async function pdfSkeleton(config,bytes,review){
 const {path:exe}=await documentTool(config,'pdfTextPath');
 const python=await resolvePython(config);if(!python.ready)throw Error('本地 Python 不可用');
 if(!Buffer.isBuffer(bytes)||bytes.length>25*1024*1024||!bytes.length)throw Error('PDF 大小无效');
 const work=await mkdtemp(join(tmpdir(),'dsh-pdf-skeleton-'));
 try{
  const pdf=join(work,'source.pdf'),out=join(work,review===undefined?'preview.json':'skeleton.docx');
  await writeFile(pdf,bytes,{flag:'wx',mode:0o600});
  const args=['-I','-B',script,review===undefined?'preview':'generate','--pdf',pdf,'--pdftotext',exe,'--output',out];
  const cairo=await documentTool(config,'pdfCairoPath',false);if(cairo)args.push('--pdftocairo',cairo.path);
  const fonts=await documentTool(config,'pdfFontsPath',false);if(fonts)args.push('--pdffonts',fonts.path);
  if(review!==undefined){const data=JSON.stringify(review);if(Buffer.byteLength(data)>1024*1024)throw Error('审核数据超限');const path=join(work,'review.json');await writeFile(path,data,{flag:'wx',mode:0o600});args.push('--review',path);}
  await exec(python.executable,args,{cwd:work,timeout:85000,maxBuffer:65536,windowsHide:true});
  const size=(await stat(out)).size;if(!size||size>8*1024*1024)throw Error('PDF 骨架输出超限');
  const result=await readFile(out);
  return review===undefined?JSON.parse(result.toString('utf8')):result;
 }catch(e){throw Error('PDF 骨架处理失败：'+String(e.stderr??e.message??e).slice(-350));}
 finally{await rm(work,{recursive:true,force:true});}
}
