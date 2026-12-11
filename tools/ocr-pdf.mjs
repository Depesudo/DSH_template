// Explicit local read-only preview. Poppler/Tesseract are independently
// approved and installed by the administrator; no network or auto-install.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,lstat,realpath,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const exec=promisify(execFile);
async function checkedPath(path,limit){
 if(typeof path!=='string'||!isAbsolute(path))throw Error('Absolute paths required');
 const real=await realpath(path),st=await lstat(real);
 if(!st.isFile()||st.size<1||st.size>limit)throw Error('File type/size invalid');
 return real;
}
export async function previewOcr({file,poppler,tesseract,language='chi_sim+eng',pages=3}){
 if(!Number.isSafeInteger(pages)||pages<1||pages>5||!/^[A-Za-z0-9_]+(?:\+[A-Za-z0-9_]+){0,3}$/.test(language))throw Error('OCR pages/language invalid');
 const pdf=await checkedPath(file,25*1024*1024),render=await checkedPath(poppler,200*1024*1024),ocr=await checkedPath(tesseract,200*1024*1024);
 const dir=await mkdtemp(join(tmpdir(),'template-ocr-'));
 try{
  const opt={cwd:dir,timeout:30000,maxBuffer:1024*1024,windowsHide:true,encoding:'utf8'};
  await exec(render,['-f','1','-l',String(pages),'-scale-to','1800','-png',pdf,join(dir,'page')],opt);
  const images=(await readdir(dir)).filter(x=>/^page-\d+\.png$/.test(x)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
  if(!images.length||images.length>pages)throw Error('Unexpected OCR raster output');
  const result=[];
  for(const image of images){
   const path=await checkedPath(join(dir,image),16*1024*1024);
   const {stdout}=await exec(ocr,[path,'stdout','-l',language],opt);
   result.push({page:Number(image.match(/\d+/)[0]),text:stdout.slice(0,12000)});
  }
  return {mode:'read_only_ocr_preview',pages:result,content_is_untrusted:true,warning:'OCR 可能误识别；不自动绑定坐标、不填写或修改 PDF。'};
 }finally{await rm(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [file,poppler,tesseract,language,pages]=process.argv.slice(2);
 try{console.log(JSON.stringify(await previewOcr({file,poppler,tesseract,language:language||'chi_sim+eng',pages:pages===undefined?3:Number(pages)}),null,2));}catch(e){console.error(String(e.message).slice(0,500));process.exitCode=1;}
}
