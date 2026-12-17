// The plugin owns all defaults. Never discover tools from PATH, the open PDF or a template directory.
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {realpath,stat,readFile,access,constants} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolvePython} from './runtime.js';
const exec=promisify(execFile);
const runtime=fileURLToPath(new URL('../runtime/',import.meta.url));
const unpack=fileURLToPath(new URL('./unpack_documents.py',import.meta.url));
const current=v=>typeof v?.get==='function'?v.get():v;
const names={pdfTextPath:'pdftotext',pdfFontsPath:'pdffonts',pdfCairoPath:'pdftocairo',sofficePath:'soffice',pdfFontPath:'Source Han Sans CN'};
const win=process.platform==='win32';
const defaults={pdfTextPath:win?'poppler/bin/pdftotext.exe':'bin/pdftotext',pdfFontsPath:win?'poppler/bin/pdffonts.exe':'bin/pdffonts',
 pdfCairoPath:win?'poppler/bin/pdftocairo.exe':'bin/pdftocairo',sofficePath:win?'office/program/soffice.com':'bin/soffice',
 pdfFontPath:'office/share/fonts/truetype/SourceHanSansCN-Regular.otf'};
let preparing;
async function prepare(){
 let marker;
 try{marker=JSON.parse(await readFile(join(runtime,'bundled.json'),'utf8'));}
 catch(e){if(e.code==='ENOENT')return null;throw Error('内置运行环境清单损坏');}
 if(!marker.documents)return null;
 if(marker.platform!==process.platform||marker.arch!==process.arch||!/^[a-f0-9]{64}$/.test(marker.documents.sha256))throw Error('内置工具不适用于当前系统或架构');
 const python=await resolvePython({});
 if(!python.ready||python.source!=='bundled')throw Error('内置 Python 不可用，无法准备文档工具');
 const sha=marker.documents.sha256;
 const cache=join(homedir(),'.dsh-template-tools');
 try{
  await exec(python.executable,['-I','-B',unpack,join(runtime,'document-tools.zip'),sha,cache],{timeout:180000,maxBuffer:65536,windowsHide:true});
 }catch(e){throw Error('内置工具校验或解压失败，请检查磁盘和用户目录权限。'+String(e.stderr??e.message).slice(-220));}
 return join(cache,sha.slice(0,24));
}
function bundled(){
 if(!preparing)preparing=prepare().catch(e=>{preparing=undefined;throw e;});
 return preparing;
}
export async function documentTool(config,key,required=true){
 if(!Object.hasOwn(names,key))throw Error('未知的文档工具');
 const v=current(config?.[key]);
 const custom=typeof v==='string'?v.trim():'';
 if(v!=null&&typeof v!=='string'||custom&&!isAbsolute(custom))throw Error(names[key]+' 须为绝对路径');
 const root=custom?null:await bundled();
 if(!root&&!custom){
  if(required)throw Error('未找到 '+names[key]+'（'+key+'），请安装配套完整版或在运行配置中填写绝对路径');
  return null;
 }
 try{
  const candidate=custom||join(root,defaults[key]);
  const path=await realpath(candidate);
  if(!custom&&path!==candidate)throw Error('链接路径');
  if(!(await stat(path)).isFile())throw Error('不是文件');
  await access(path,key==='pdfFontPath'||win?constants.R_OK:constants.X_OK);
  return {path,source:custom?'configured':'bundled'};
 }catch{throw Error((custom?'手动指定的 ':'内置的 ')+names[key]+' 不可用，请检查路径或重新安装完整包');}
}
export async function documentHealth(config){
 const rows=await Promise.all(Object.keys(names).map(async key=>{
  let t;
  try{
   t=await documentTool(config,key,false);
   if(!t)return [key,{ready:false,source:'missing',reason:'未配套或未配置'}];
   if(key==='pdfFontPath'){
    const size=(await stat(t.path)).size;
    if(size<12||size>20*1024*1024||!/[.](ttf|otf)$/i.test(t.path))throw Error('字体格式或大小不受支持');
    return [key,{ready:true,source:t.source}];
   }
   const office=key==='sofficePath';
   const r=await exec(t.path,office?['--headless','--version']:['-v'],{timeout:15000,windowsHide:true,maxBuffer:65536});
   const version=(r.stdout+'\n'+r.stderr).split(/\r?\n/).find(line=>line.toLowerCase().includes(office?'libreoffice':names[key]));
   if(!version)throw Error('工具版本信息无效');
   return [key,{ready:true,source:t.source,version:version.slice(0,90)}];
  }catch(e){return [key,{ready:false,source:t?.source??(current(config?.[key])?'configured':'bundled'),reason:t?'无法启动 '+names[key]:String(e.message).slice(0,250)}];}
 }));
 return Object.fromEntries(rows);
}
