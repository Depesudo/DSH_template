import { readdir, realpath, lstat, readFile, mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { resolve, relative, join, extname, basename, isAbsolute, sep } from 'node:path';
import { createHash } from 'node:crypto';
import {registered,registeredLoad} from './registry.js';
import {defaultPaths} from './paths.js';
import {office,officeFormats} from './office.js';
import {fillPdf} from './pdf.js';
import {buildQuality} from './quality.js';
import {validateDerivePolicy,validateEdits} from './derive.js';
import {validateLayoutPolicy} from './layout-verify.js';
import {analyzeBytes,defaultDefinitions,validateDefinitions,bindingsFor,valuesFor,advancedTypes} from './analysis.js';
const types = new Set(['.docx','.xlsx','.pptx','.pdf','.md','.txt']);
const max = 25 * 1024 * 1024;
const hash = b => createHash('sha256').update(b).digest('hex');
const inside = (root, path) => { const r = relative(root,path); return r !== '' && r !== '..' && !r.startsWith('..'+sep) && !isAbsolute(r); };
export async function roots(config={},defaults=defaultPaths) {
  const get = v => typeof v?.get === 'function' ? v.get() : v;
  const choose = (value,fallback) => typeof value==='string'&&value.trim()?value.trim():fallback;
  const a=choose(get(config?.templateDir),defaults.templateDir);
  const b=choose(get(config?.outputDir),defaults.outputDir);
  if(!isAbsolute(a)||!isAbsolute(b)) throw Error('模板和输出目录必须是独立的绝对路径');
  await mkdir(a,{recursive:true});
  await mkdir(b,{recursive:true});
  const source=await realpath(a), output=await realpath(b);
  if(relative(source,output)==='' || inside(source,output) || inside(output,source)) throw Error('模板和输出目录不得重叠');
  if(!(await lstat(source)).isDirectory() || !(await lstat(output)).isDirectory()) throw Error('配置路径必须为目录');
  return {source,output};
}
export async function scan(source) {
  const items=[]; let count=0;
  async function walk(dir,depth) {
    if(depth>8) throw Error('目录层级超过8');
    for(const e of await readdir(dir,{withFileTypes:true})) {
      if(++count>5000) throw Error('目录项目超过5000');
      if(e.name.startsWith('.') || e.name.startsWith('~$') || e.isSymbolicLink()) continue;
      const p=join(dir,e.name); if(e.isDirectory()) { await walk(p,depth+1); continue; }
      if(!e.isFile() || !types.has(extname(p).toLowerCase())) continue;
      const st=await lstat(p); if(st.size>max) continue;
      const r=relative(source,p).split(sep).join('/');
      items.push({id:hash(r),name:basename(p),category:r.includes('/')?r.split('/')[0]:'未分类',format:extname(p).slice(1).toLowerCase(),relativePath:r,size:st.size});
    }
  }
  await walk(source,0); items.push(...await registered(source)); return items.sort((a,b)=>a.relativePath.localeCompare(b.relativePath));
}
export {search} from './search.js';
export async function load(source,id) {
  source=await realpath(source);
  if(typeof id==='string'&&id.startsWith('managed-'))return registeredLoad(source,id);
  const item=(await scan(source)).find(x=>x.id===id); if(!item) throw Error('模板不存在，请重新检索');
  // Canonicalize the trusted root first (Windows can change drive/name case).
  // Explicitly inspect every component so normalizing case does not permit links.
  let p=source;
  for(const segment of item.relativePath.split('/')) {
    if(!segment || segment==='.' || segment==='..') throw Error('不允许链接或越界路径');
    p=join(p,segment); if((await lstat(p)).isSymbolicLink()) throw Error('不允许链接或越界路径');
  }
  const actual=await realpath(p);
  if(!inside(source,actual) || relative(p,actual)!=='') throw Error('不允许链接或越界路径');
  const st=await lstat(p); if(!st.isFile() || st.size>max) throw Error('文件不可用');
  const bytes=await readFile(p); if(bytes.length>max) throw Error('文件过大');
  return {item,bytes,sha256:hash(bytes)};
}
export function fields(text) { return [...new Set([...text.matchAll(/\{\{([A-Za-z_][A-Za-z0-9_]{0,63})\}\}/g)].map(x=>x[1]))]; }
export function render(text,values) {
  if(!values || typeof values!=='object' || Array.isArray(values)) throw Error('字段必须为对象');
  const keys=fields(text);
  for(const k of keys) if(!Object.hasOwn(values,k) || typeof values[k]!=='string' || values[k].length>100000) throw Error('缺少或无效字段: '+k);
  for(const k of Object.keys(values)) if(!keys.includes(k)) throw Error('未知字段: '+k);
  let size=Buffer.byteLength(text);for(const m of text.matchAll(/\{\{([A-Za-z_][A-Za-z0-9_]{0,63})\}\}/g)){size+=Buffer.byteLength(values[m[1]])-m[0].length;if(size>max)throw Error('生成结果过大');}
  const result=text.replace(/\{\{([A-Za-z_][A-Za-z0-9_]{0,63})\}\}/g,(_,k)=>values[k]);
  if(Buffer.byteLength(result)>max) throw Error('生成结果过大'); return result;
}
export async function generate(config,args,options={}) {
  const {source,output}=await roots(config); const {item,bytes,sha256}=await load(source,args.id);
  if(args.sha256!==sha256 || (item.registered&&args.version!==item.version)) throw Error('模板版本发生变化或缺少注册版本号，请重新读取并确认');
  let result=bytes,renderer,fieldCount=0,fontStatus;
  const mode=args.mode??(args.values===undefined?'copy':'fill');
  if(!['copy','fill','derive'].includes(mode)||mode==='copy'&&(args.values!==undefined||args.edits!==undefined)||mode==='fill'&&(args.values===undefined||args.edits!==undefined)||mode==='derive'&&(args.values!==undefined||args.edits===undefined))throw Error('生成模式与参数不匹配');
  if(mode==='derive'){
    if(!item.registered||item.format!=='docx'||!item.derivePolicy?.regions?.length)throw Error('仅管理员审核发布了派生区域的 DOCX 模板支持 derive');
    const report=await analyzeBytes(config,item.format,bytes),defs=item.fieldDefinitions===undefined?defaultDefinitions(report):validateDefinitions(report,item.fieldDefinitions);
    const policy=validateDerivePolicy(report,item.derivePolicy,defs),edits=validateEdits(policy,args.edits);
    const generated=await office(config,item.format,bytes,undefined,{edits,returnReport:true});
    result=generated.bytes;renderer=generated.report;fieldCount=edits.length;fontStatus={requiredFonts:report.requiredFonts??[],fontDetection:report.fontDetection};
  }else if(mode==='fill'){
    let values=args.values,bindings,fieldTypes;
    const report=item.fieldDefinitions!==undefined||item.format==='docx'?await analyzeBytes(config,item.format,bytes):undefined;
    if(report?.styleProfile)fontStatus={requiredFonts:report.requiredFonts??[],fontDetection:report.fontDetection};
    if(item.fieldDefinitions!==undefined){
      const defs=validateDefinitions(report,item.fieldDefinitions);
      if(!defs.length)throw Error('此模板没有可填写字段，只支持原样复制');
      values=valuesFor(defs,values);bindings=bindingsFor(defs);
      fieldTypes=Object.fromEntries(defs.filter(d=>advancedTypes.has(d.type)).map(d=>[d.key,d.type]));
    }
    if(['md','txt'].includes(item.format)){
      const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      result=Buffer.from(render(text,values));fieldCount=Object.keys(values).length;
      renderer={kind:'utf8_text',status:'structural_pass',field_count:fieldCount};
    }else if(officeFormats.has(item.format)){
      const generated=await office(config,item.format,bytes,values,{bindings,fieldTypes,returnReport:true});
      result=generated.bytes;renderer=generated.report;fieldCount=Object.keys(values).length;
    }else if(item.format==='pdf'){
      const generated=await fillPdf(config,bytes,values,bindings,{returnReport:true});
      result=generated.bytes;renderer=generated.report;fieldCount=Object.keys(values).length;
    }else throw Error('不支持的文档格式');
  }
  // No output directory or report exists for an unsuccessful render.
  let quality=buildQuality({item,source:bytes,output:result,templateSha:sha256,mode,fieldCount,renderer,fontStatus});
  if(typeof options?.augmentQuality==='function'){
    const extra=await options.augmentQuality({item,source:bytes,output:result,templateSha:sha256,quality});
    if(extra&&typeof extra==='object'&&!Array.isArray(extra))quality={...quality,...extra};
  }
  const dir=await mkdtemp(join(output,'task-')),path=join(dir,item.name),qualityPath=join(dir,'quality-report.json');
  try{
    await writeFile(path,result,{flag:'wx'});
    await writeFile(qualityPath,JSON.stringify(quality,null,2)+'\n',{flag:'wx',mode:0o600});
    if(hash(await readFile(path))!==quality.output_sha256)throw Error('输出写入校验失败');
    if(JSON.parse(await readFile(qualityPath,'utf8')).output_sha256!==quality.output_sha256)throw Error('质量报告写入校验失败');
  }catch(e){await rm(dir,{recursive:true,force:true});throw e;}
  return {path,template_id:item.id,template_sha256:sha256,template_version:item.version??null,mode,output_sha256:quality.output_sha256,quality_path:qualityPath,quality_status:quality.status,quality_warnings:quality.warnings,visual_review_required:quality.visual_review_required,...(quality.template_family?{template_family:quality.template_family}:{}),...(quality.family_check?{family_check:quality.family_check}:{}),...(fontStatus??{})};
}

export async function analyzeTemplate(config,id){const {item,bytes}=await load((await roots(config)).source,id);const report=await analyzeBytes(config,item.format,bytes);const definitions=item.fieldDefinitions===undefined?defaultDefinitions(report):validateDefinitions(report,item.fieldDefinitions);return {...report,id:item.id,version:item.version??null,fieldDefinitions:definitions,...(item.derivePolicy?{derivePolicy:validateDerivePolicy(report,item.derivePolicy,definitions)}:{})};}
export async function detail(config,id){
 const {item,bytes,sha256}=await load((await roots(config)).source,id);let keys=[],modes=['copy'],warning,definitions=[],layout,policy;
 try{const report=await analyzeBytes(config,item.format,bytes);definitions=item.fieldDefinitions===undefined?defaultDefinitions(report):validateDefinitions(report,item.fieldDefinitions);keys=definitions.map(d=>d.key);if(keys.length&&!(item.fieldDefinitions===undefined&&Object.keys(report.mediaFields??{}).length))modes.push('fill');else if(keys.length)warning='PPT 图片或图表标记须先审核发布';
 if(report.styleProfile)layout={styleSummary:{schema:report.styleProfile.schema,coordinates:report.styleProfile.coordinates,sections:report.styleProfile.sections.map(s=>({widthPt:s.widthPt,heightPt:s.heightPt,orientation:s.orientation})),truncated:report.styleProfile.truncated},requiredFonts:report.requiredFonts??[],fontDetection:report.fontDetection};
 if(item.derivePolicy){policy=validateDerivePolicy(report,item.derivePolicy,definitions);if(policy.regions.length)modes.push('derive');}
 }
 catch(e){warning=e.message;}
 const {derivePolicy:storedPolicy,layoutPolicy:storedLayoutPolicy,...publicItem}=item;
 let reviewedLayoutPolicy;
 if(storedLayoutPolicy){
  try{reviewedLayoutPolicy=validateLayoutPolicy(storedLayoutPolicy,sha256);}
  catch(e){warning='已保存版式规则无效，需管理员重新审核：'+e.message;}
 }
 return {...publicItem,sha256,fields:keys,fieldDefinitions:definitions,modes,...(layout??{}),
  ...(policy?{derivePolicy:policy}:{}),
  ...(reviewedLayoutPolicy?{layoutPolicy:reviewedLayoutPolicy,layoutPolicyRevision:item.layoutPolicyRevision??1,
    ...(item.layoutPolicySavedAt?{layoutPolicySavedAt:item.layoutPolicySavedAt}:{})}:{}),
  ...(warning?{warning}:{})};
}
