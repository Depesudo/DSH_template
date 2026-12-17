import {mkdir,realpath,lstat,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {registered,registeredLoad} from './registry.js';
import {analyzeBytes} from './analysis.js';
import {generate,roots} from './core.js';

const digest=value=>createHash('sha256').update(value).digest('hex');
const clean=(value,max,required=false)=>typeof value==='string'&&value.length<=max&&(!required||!!value.trim())&&!/[\x00-\x1f\x7f]/.test(value);
const familyIdPattern=/^family-[a-f0-9-]{36}$/;
const shaPattern=/^[a-f0-9]{64}$/;
const presets=new Set(['gongwen','technical_report','custom']);
const sourceFormats=new Set(['docx','md','txt']);

async function stateDir(source){
 const root=await realpath(source),dir=join(root,'.template-center');
 await mkdir(dir,{recursive:true});
 const st=await lstat(dir);
 if(!st.isDirectory()||await realpath(dir)!==dir)throw Error('模板族存储目录不得为链接');
 return dir;
}
async function readState(dir){
 try{
  const path=join(dir,'families.json'),st=await lstat(path);
  if(!st.isFile()||st.size>4*1024*1024)throw Error('模板族注册表异常');
  const value=JSON.parse(await readFile(path,'utf8'));
  if(value.schema!==1||!Array.isArray(value.families)||value.families.length>200)throw Error('模板族注册表格式异常');
  return value;
 }catch(error){if(error.code==='ENOENT')return {schema:1,families:[]};throw error;}
}
async function mutate(source,fn){
 const dir=await stateDir(source),lock=join(dir,'families.write.lock');
 try{await mkdir(lock);}catch(error){if(error.code==='EEXIST')throw Error('已有模板族更新任务，请稍后重试');throw error;}
 let temp;
 try{
  const state=await readState(dir),result=await fn(state);
  const payload=JSON.stringify(state,null,2);
  if(Buffer.byteLength(payload)>4*1024*1024)throw Error('模板族注册表超过4MiB');
  temp=join(dir,'families-'+randomUUID()+'.tmp');
  await writeFile(temp,payload,{flag:'wx',mode:0o600});
  await rename(temp,join(dir,'families.json'));
  return result;
 }finally{if(temp)await rm(temp,{force:true});await rm(lock,{recursive:true,force:true});}
}
function canonical(value){
 return value.normalize('NFKC').toLocaleLowerCase('zh-CN')
  .replace(/^\s*#{1,6}\s*/,'')
  .replace(/^\s*(?:(?:第[一二三四五六七八九十百千万0-9]+[章节部分条])|(?:[一二三四五六七八九十]+[、.．])|(?:[（(][一二三四五六七八九十0-9]+[）)]))\s*/,'')
  .replace(/\s+/g,' ').replace(/[，。；：、,.!?！？:;（）()【】\[\]{}<>《》“”"'\u00b7]/g,'').trim();
}
function hintsFor(preset){
 if(preset==='gongwen')return ['标题与文号','主送机关','正文','落款与日期'].map(label=>({label,evidence:false,note:'仅供管理员检查，不代表法定或强制公文标准'}));
 if(preset==='technical_report')return ['摘要','背景与目标','方法或方案','结果与分析','结论','附录'].map(label=>({label,evidence:false,note:'仅供管理员检查，不代表行业强制标准'}));
 return [];
}
function validateMembers(members){
 if(!Array.isArray(members)||members.length<2||members.length>20)throw Error('模板族至少选择2份、最多20份已注册参考模板');
 const ids=new Set();
 return members.map(member=>{
  if(!member||typeof member!=='object'||Array.isArray(member)||Object.keys(member).some(k=>!['id','version','sha256'].includes(k))||
   typeof member.id!=='string'||!member.id.startsWith('managed-')||!Number.isSafeInteger(member.version)||member.version<1||
   typeof member.sha256!=='string'||!shaPattern.test(member.sha256)||ids.has(member.id))throw Error('参考模板标识、版本或摘要无效');
  ids.add(member.id);
  return {id:member.id,version:member.version,sha256:member.sha256};
 });
}
export async function analyzeTemplateFamily(config,source,{members,preset='custom'}){
 const refs=validateMembers(members);
 if(!presets.has(preset))throw Error('模板族预设无效');
 const documents=[];
 for(const ref of refs){
  const current=await registeredLoad(source,ref.id);
  if(current.item.version!==ref.version||current.sha256!==ref.sha256)throw Error('参考模板版本或摘要已变化，请刷新后重新分析');
  if(!sourceFormats.has(current.item.format))throw Error('模板族仅支持 DOCX、MD、TXT 注册模板。PDF 请先通过「PDF 转 Word」转换，核对后发布为 DOCX 模板');
  const report=await analyzeBytes(config,current.item.format,current.bytes);
  documents.push({source:{id:current.item.id,name:current.item.name,category:current.item.category,format:current.item.format,version:current.item.version,sha256:current.sha256},report});
 }
 const groups=new Map(),warnings=[];
 for(const doc of documents){
  warnings.push(...(doc.report.warnings??[]).slice(0,4));
  const structure=(doc.report.structure??[]).slice(0,80);
  for(const entry of structure){
   if(!entry||typeof entry.text!=='string'||!entry.text.trim())continue;
   const kind=entry.kind==='heading'?'section':entry.kind==='table_row'||entry.kind==='paragraph'?'key_block':null;
   if(!kind)continue;
   const label=(kind==='section'?entry.text.trim().replace(/^#{1,6}\s*/,''):entry.text.trim()).slice(0,240),normalized=canonical(label);
   const displayLabel=label.replace(/^\s*(?:(?:第[一二三四五六七八九十百千万0-9]+[章节部分条])|(?:[一二三四五六七八九十]+[、.．])|(?:[（(][一二三四五六七八九十0-9]+[）)]))\s*/,'').trim()||label;
   if(normalized.length<2)continue;
   const key=(kind==='section'?'sec_':'blk_')+digest(kind+'\0'+normalized).slice(0,20);
   let group=groups.get(key);
   if(!group){group={candidateKey:key,kind,label:displayLabel,variants:[],sourceIds:new Set(),occurrences:0};groups.set(key,group);}
   group.occurrences++;
   group.sourceIds.add(doc.source.id);
   if(group.variants.length<8&&!group.variants.some(v=>v.text===label&&v.sourceId===doc.source.id)){
    group.variants.push({text:label,sourceId:doc.source.id,sourceName:doc.source.name,version:doc.source.version,location:clean(entry.location,220)?entry.location:''});
   }
  }
 }
 const candidates=[...groups.values()].filter(g=>g.kind==='section'||g.sourceIds.size>=2||g.occurrences>=2)
  .map(g=>({candidateKey:g.candidateKey,kind:g.kind,label:g.label,variants:g.variants,
   sourceIds:[...g.sourceIds],occurrences:g.occurrences,sourceCount:g.sourceIds.size,
   frequency:Number((g.sourceIds.size/documents.length).toFixed(3)),
   suggestedRequired:g.kind==='section'&&g.sourceIds.size>=Math.ceil(documents.length/2)}))
  .sort((a,b)=>(a.kind===b.kind?b.sourceCount-a.sourceCount||b.occurrences-a.occurrences:a.kind==='section'?-1:1)||a.label.localeCompare(b.label,'zh-CN'))
  .slice(0,80);
 const sources=documents.map(d=>d.source);
 const identity={preset,sources,candidates};
 const analysisId=digest(JSON.stringify(identity));
 return {analysisId,preset,sources,candidates,hints:hintsFor(preset),
  warnings:[...new Set(warnings)].slice(0,20),sourceCount:sources.length,candidateCount:candidates.length,
  content_is_untrusted:true,review_required:true};
}
async function freshness(source,family){
 const current=new Map((await registered(source)).map(item=>[item.id,item]));
 return family.sources.map(ref=>{
  const item=current.get(ref.id);
  return {id:ref.id,name:ref.name,version:ref.version,sha256:ref.sha256,
   stale:!item||item.version!==ref.version||item.sha256!==ref.sha256,
   currentVersion:item?.version??null};
 });
}
export async function listTemplateFamilies(source){
 const state=await readState(await stateDir(source));
 const out=[];
 for(const family of state.families){
  const sources=await freshness(source,family);
  out.push({id:family.id,name:family.name,description:family.description,preset:family.preset,
   revision:family.revision,sourceCount:family.sources.length,sectionCount:family.sections.length,
   requiredCount:family.sections.filter(s=>s.required).length,exceptionCount:family.exceptions.length,
   stale:sources.some(s=>s.stale),updatedAt:family.updatedAt});
 }
 return out.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
}
export async function getTemplateFamily(source,{id}){
 if(typeof id!=='string'||!familyIdPattern.test(id))throw Error('模板族标识无效');
 const state=await readState(await stateDir(source)),family=state.families.find(x=>x.id===id);
 if(!family)throw Error('模板族不存在');
 const sourceStatus=await freshness(source,family);
 return {...family,sourceStatus,stale:sourceStatus.some(s=>s.stale)};
}
export async function saveTemplateFamily(config,source,args){
 const {id,name,description='',preset='custom',members,analysisId,sections,exceptions=[],expectedRevision,confirm}=args;
 if(confirm!==true||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('保存模板族必须明确确认并提交当前修订号');
 if(!clean(name,80,true)||!clean(description,500)||!presets.has(preset)||typeof analysisId!=='string'||!shaPattern.test(analysisId))throw Error('模板族名称、描述、预设或分析摘要无效');
 if(id!==undefined&&(typeof id!=='string'||!familyIdPattern.test(id)))throw Error('模板族标识无效');
 const analysis=await analyzeTemplateFamily(config,source,{members,preset});
 if(analysis.analysisId!==analysisId)throw Error('参考模板或结构分析结果已变化，请重新分析后保存');
 if(!Array.isArray(sections)||sections.length<1||sections.length>80)throw Error('至少审核一项模板族结构，最多80项');
 const candidates=new Map(analysis.candidates.map(c=>[c.candidateKey,c]));
 const seen=new Set();
 const reviewed=sections.map(section=>{
  if(!section||typeof section!=='object'||Array.isArray(section)||Object.keys(section).some(k=>!['candidateKey','required'].includes(k))||
   typeof section.candidateKey!=='string'||typeof section.required!=='boolean'||seen.has(section.candidateKey)||!candidates.has(section.candidateKey))throw Error('模板族结构必须来自本次分析候选并且不能重复');
  seen.add(section.candidateKey);
  const candidate=candidates.get(section.candidateKey);
  return {...candidate,required:section.required};
 });
 if(!Array.isArray(exceptions)||exceptions.length>40)throw Error('模板族例外最多40项');
 const allowedSources=new Set(analysis.sources.map(s=>s.id));
 const reviewedExceptions=exceptions.map(entry=>{
  if(!entry||typeof entry!=='object'||Array.isArray(entry)||Object.keys(entry).some(k=>!['label','reason','sourceIds'].includes(k))||
   !clean(entry.label,100,true)||!clean(entry.reason,500,true)||!Array.isArray(entry.sourceIds)||entry.sourceIds.length>20||
   entry.sourceIds.some(sourceId=>typeof sourceId!=='string'||!allowedSources.has(sourceId)))throw Error('例外必须填写名称、原因及有效来源模板');
  return {label:entry.label.trim(),reason:entry.reason.trim(),sourceIds:[...new Set(entry.sourceIds)]};
 });
 const savedAt=new Date().toISOString();
 return mutate(source,state=>{
  let family;
  if(id){
   family=state.families.find(x=>x.id===id);
   if(!family)throw Error('待更新模板族不存在');
   if(family.revision!==expectedRevision)throw Error('模板族已被其他管理员修改，请重新读取后再保存');
  }else{
   if(expectedRevision!==0)throw Error('新模板族初始修订号必须为0');
   if(state.families.length>=200)throw Error('模板族数量达到200');
   if(state.families.some(x=>x.name.normalize('NFKC').toLowerCase()===name.normalize('NFKC').toLowerCase()))throw Error('模板族名称已存在');
   family={id:'family-'+randomUUID(),createdAt:savedAt,revision:0};
   state.families.push(family);
  }
  if(state.families.some(x=>x.id!==family.id&&x.name.normalize('NFKC').toLowerCase()===name.normalize('NFKC').toLowerCase()))throw Error('模板族名称已存在');
  Object.assign(family,{name:name.trim(),description:description.trim(),preset,hints:analysis.hints,
   analysisId:analysis.analysisId,analysisWarnings:analysis.warnings,sources:analysis.sources,
   sections:reviewed,exceptions:reviewedExceptions,revision:family.revision+1,updatedAt:savedAt});
  return family;
 });
}


function familyCandidateKey(kind,label){
 const normalized=canonical(label);
 return (kind==='section'?'sec_':'blk_')+digest(kind+'\0'+normalized).slice(0,20);
}
function familyStructureEntries(report){
 return (report.structure??[]).slice(0,200).filter(entry=>entry&&typeof entry.text==='string'&&entry.text.trim()).map(entry=>{
  const kind=entry.kind==='heading'?'section':entry.kind==='table_row'||entry.kind==='paragraph'?'key_block':null;
  const label=kind==='section'?entry.text.trim().replace(/^#{1,6}\s*/,''):entry.text.trim();
  return kind&&canonical(label).length>=2?{kind,label,key:familyCandidateKey(kind,label)}:null;
 }).filter(Boolean);
}
function familyStructureMatches(entries,section){
 if(entries.some(entry=>entry.kind===section.kind&&entry.key===section.candidateKey))return true;
 if(section.kind!=='key_block')return false;
 // For reviewed paragraphs containing {{field}} placeholders, compare the
 // stable literal fragments while allowing generated field values to differ.
 const variants=(section.variants??[]).map(v=>v.text).filter(x=>typeof x==='string');
 return variants.some(pattern=>{
  const fragments=pattern.split(/\{\{[A-Za-z_][A-Za-z0-9_]{0,63}\}\}/g).map(canonical).filter(x=>x.length>=2);
  return fragments.length>0&&entries.some(entry=>entry.kind==='key_block'&&fragments.every(fragment=>canonical(entry.label).includes(fragment)));
 });
}
export async function generateWithFamily(config,args){
 const hasFamilyId=args.familyId!==undefined,hasFamilyRevision=args.familyRevision!==undefined;
 if(!hasFamilyId&&!hasFamilyRevision)return generate(config,args);
 if(!hasFamilyId||!Number.isSafeInteger(args.familyRevision)||args.familyRevision<1)throw Error('应用模板族必须同时指定模板族 ID 和有效修订号');
 const source=(await roots(config)).source;
 const family=await getTemplateFamily(source,{id:args.familyId});
 if(family.stale)throw Error('模板族来源版本已变化，请管理员重新分析并审核后再使用');
 if(family.revision!==args.familyRevision)throw Error('模板族修订号已变化，请重新读取模板族详情');
 const member=family.sources.find(s=>s.id===args.id);
 if(!member||member.version!==args.version||member.sha256!==args.sha256)throw Error('所选模板不属于该模板族的当前来源版本');
 return generate(config,args,{augmentQuality:async({output,quality})=>{
  const latest=await getTemplateFamily(source,{id:family.id});
  if(latest.stale||latest.revision!==family.revision)throw Error('生成期间模板族来源或修订号发生变化，请刷新后重试');
  const current=latest.sources.find(s=>s.id===member.id);
  if(!current||current.version!==member.version||current.sha256!==member.sha256)throw Error('生成期间参考模板版本发生变化，请刷新后重试');
  const declaredRequired=family.sections.filter(s=>s.required);
  const exceptions=family.exceptions.filter(e=>!e.sourceIds?.length||e.sourceIds.includes(member.id));
  const required=declaredRequired.filter(section=>!exceptions.some(exception=>canonical(exception.label)===canonical(section.label)));
  const excepted=declaredRequired.filter(section=>!required.includes(section));
  let check;
  if(!required.length){
   check={status:'not_applicable',declared_required_count:declaredRequired.length,required_count:0,matched_count:0,
    missing_required:[],excepted_required:excepted.map(s=>s.label)};
  }else{
   try{
    const report=await analyzeBytes(config,member.format,output);
    const entries=familyStructureEntries(report);
    const missing=required.filter(section=>!familyStructureMatches(entries,section));
    check={status:missing.length?'fail':'pass',declared_required_count:declaredRequired.length,
     required_count:required.length,matched_count:required.length-missing.length,
     missing_required:missing.map(s=>({candidateKey:s.candidateKey,kind:s.kind,label:s.label})),
     excepted_required:excepted.map(s=>s.label)};
   }catch(error){
    check={status:'not_verified',declared_required_count:declaredRequired.length,required_count:required.length,
     matched_count:0,missing_required:[],excepted_required:excepted.map(s=>s.label),
     reason:String(error?.message??error).slice(0,300)};
   }
  }
  check={...check,family_id:family.id,family_revision:family.revision,
   note:'仅核对可解析的标题、段落和表格行结构，不代表语义、视觉或业务合规。'};
  const warnings=[...(quality.warnings??[])];
  if(check.status==='fail')warnings.push({code:'family_required_structure_missing',
   sections:check.missing_required.map(s=>s.label),
   message:'生成文件缺少模板族已审核的必需结构；请补充内容后重新生成，或由管理员修订模板族。'});
  if(check.status==='not_verified')warnings.push({code:'family_structure_not_verified',
   message:'模板族结构未能核验：'+(check.reason??'解析证据不足')});
  return {template_family:{id:family.id,name:family.name,revision:family.revision,preset:family.preset,
    source_count:family.sources.length,source_template_id:member.id,source_template_version:member.version},
   family_check:check,warnings};
 }});
}
