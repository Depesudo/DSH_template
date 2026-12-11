// Administrator-run local visual evidence. Does not certify visual fidelity.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile,realpath,lstat,mkdtemp,mkdir,rm,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,resolve,isAbsolute,extname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
const exec=promisify(execFile),sha=b=>createHash('sha256').update(b).digest('hex');
async function file(path,limit){
 if(typeof path!=='string'||!isAbsolute(path))throw Error('Absolute file paths required');
 const p=await realpath(path),s=await lstat(p);if(!s.isFile()||s.size<1||s.size>limit)throw Error('File type or size invalid');return p;
}
export async function visualReview({original,generated,outputParent,soffice,pdftoppm,pdfinfo,maxPages=5}){
 if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>20)throw Error('Preview page limit must be 1–20');
 const a=await file(original,25*1024*1024),b=await file(generated,25*1024*1024),ext=extname(a).toLowerCase();
 if(ext!==extname(b).toLowerCase()||!['.docx','.xlsx','.pptx','.pdf'].includes(ext))throw Error('Select two files of the same supported format');
 if(!isAbsolute(outputParent))throw Error('Absolute output parent required');
 const parent=await realpath(outputParent);if(!(await lstat(parent)).isDirectory())throw Error('Output parent must be a directory');
 const ppm=await file(pdftoppm,200*1024*1024),info=await file(pdfinfo,200*1024*1024),converter=ext==='.pdf'?null:await file(soffice,200*1024*1024);
 const work=await mkdtemp(join(tmpdir(),'template-visual-'));let out;
 try{
  out=await mkdtemp(join(parent,'visual-review-'));
  const opt={cwd:work,timeout:60000,maxBuffer:1024*1024,windowsHide:true,encoding:'utf8',env:{...process.env,LC_ALL:'C',LANG:'C'}};
  async function render(input,label){
   const hash=sha(await readFile(input)),folder=join(work,label);await mkdir(folder);
   let pdf=input;
   if(converter){
    const profile=pathToFileURL(join(folder,'private-profile')).href;
    await exec(converter,['-env:UserInstallation='+profile,'--headless','--nologo','--nodefault','--norestore','--convert-to','pdf','--outdir',folder,input],opt);
    pdf=await file(join(folder,basename(input,extname(input))+'.pdf'),100*1024*1024);
   }
   const {stdout}=await exec(info,[pdf],opt),m=/^Pages:\s*(\d+)\s*$/m.exec(stdout);
   if(!m||Number(m[1])<1||Number(m[1])>1000)throw Error('PDF page count unavailable or exceeds limit');
   const pageCount=Number(m[1]),shown=Math.min(maxPages,pageCount);
   await exec(ppm,['-f','1','-l',String(shown),'-scale-to','1500','-png',pdf,join(folder,'page')],opt);
   const pngs=(await readdir(folder)).filter(x=>/^page-\d+\.png$/.test(x)).sort((x,y)=>Number(x.match(/\d+/)[0])-Number(y.match(/\d+/)[0]));
   if(pngs.length!==shown)throw Error('Unexpected preview page count');
   const previews=[];
   for(const png of pngs){
    const src=await file(join(folder,png),16*1024*1024),bytes=await readFile(src);
    if(bytes.length<24||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid PNG preview');
    const page=Number(png.match(/\d+/)[0]),name=label+'-page-'+page+'.png';
    await writeFile(join(out,name),bytes,{flag:'wx'});
    previews.push({page,file:name,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:sha(bytes)});
   }
   if(sha(await readFile(input))!==hash)throw Error('Source changed during preview');
   return {sha256:hash,page_count:pageCount,shown_pages:shown,previews};
  }
  const first=await render(a,'original'),second=await render(b,'generated'),warnings=[];
  if(first.page_count!==second.page_count)warnings.push('page_count_changed');
  if(first.page_count>maxPages||second.page_count>maxPages)warnings.push('preview_truncated');
  const pairs=first.previews.filter(p=>second.previews.some(q=>q.page===p.page)).map(p=>{
   const q=second.previews.find(x=>x.page===p.page);return {page:p.page,original:p.file,generated:q.file,same_dimensions:p.width===q.width&&p.height===q.height,identical_preview_file:p.sha256===q.sha256};
  });
  if(pairs.some(p=>!p.same_dimensions))warnings.push('preview_dimensions_changed');
  const report={schema:1,status:'manual_review_required',renderer:converter?'LibreOffice/Poppler':'Poppler',original:first,generated:second,pairs,warnings,limitations:'Page previews and hashes do not prove visual fidelity. Review expected content, clipping, font substitution, formulas, and layout in the actual enterprise viewer.'};
  await writeFile(join(out,'visual-review.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  return {directory:out,report};
 }catch(e){if(out)await rm(out,{recursive:true,force:true});throw e;}finally{await rm(work,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [original,generated,outputParent,soffice,pdftoppm,pdfinfo,maxPages]=process.argv.slice(2);
 try{console.log(JSON.stringify(await visualReview({original,generated,outputParent,soffice,pdftoppm,pdfinfo,maxPages:maxPages===undefined?5:Number(maxPages)}),null,2));}catch(e){console.error(String(e.message).slice(0,500));process.exitCode=1;}
}
