import {mkdir,realpath,lstat,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {join,extname,basename} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {normalizeDefinitions} from './analysis.js';
import {normalizeDerivePolicy} from './derive.js';
import {validateLayoutPolicy} from './layout-verify.js';
export const digest=b=>createHash('sha256').update(b).digest('hex');
const formats=new Set(['docx','xlsx','pptx','pdf','md','txt']);
const limit=25*1024*1024;
const idPattern=/^managed-[a-f0-9-]{36}$/;
const hex=/^[a-f0-9]{64}$/;
const text=(v,n,required=false)=>{if(typeof v!=='string'||v.length>n||(required&&!v.trim())||/[\x00-\x1f\x7f]/.test(v))throw Error('名称或元数据无效');return v.trim();};
function metadata(m){
 const name=text(m.name,180,true),format=extname(name).slice(1).toLowerCase();
 if(name!==basename(name)||/[\\/:*?"<>|]/.test(name)||name.startsWith('.')||name.endsWith('.')||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)||!formats.has(format))throw Error('文件名或类型不受支持');
 const aliases=m.aliases??[];if(!Array.isArray(aliases)||aliases.length>20)throw Error('别名最多20个');
 return {name,format,category:text(m.category??'未分类',80,true),description:text(m.description??'',500),aliases:[...new Set(aliases.map(a=>text(a,80,true)))]};
}
async function checkedDir(path){await mkdir(path,{recursive:true});if(!(await lstat(path)).isDirectory()||await realpath(path)!==path)throw Error('注册中心目录不得为链接');return path;}
async function state(source){return checkedDir(join(await realpath(source),'.template-center'));}
async function readState(dir){try{const p=join(dir,'registry.json'),s=await lstat(p);if(!s.isFile()||s.size>16*1024*1024)throw Error('注册表异常');const r=JSON.parse(await readFile(p,'utf8'));if(r.schema!==1||!Array.isArray(r.records)||r.records.length>1000||(r.trash!==undefined&&(!Array.isArray(r.trash)||r.trash.length>1000)))throw Error('注册表格式异常');return {...r,trash:r.trash??[]};}catch(e){if(e.code==='ENOENT')return {schema:1,records:[],trash:[]};throw e;}}
async function mutate(source,fn){const dir=await state(source),lock=join(dir,'write.lock');try{await mkdir(lock);}catch(e){if(e.code==='EEXIST')throw Error('已有更新任务，请稍后重试；异常退出请联系管理员');throw e;}let tmp;try{const r=await readState(dir),result=await fn(r,dir);const payload=JSON.stringify(r,null,2);if(Buffer.byteLength(payload)>16*1024*1024)throw Error('注册表超过16MiB');tmp=join(dir,'registry-'+randomUUID()+'.tmp');await writeFile(tmp,payload,{flag:'wx',mode:0o600});await rename(tmp,join(dir,'registry.json'));return result;}finally{if(tmp)await rm(tmp,{force:true});await rm(lock,{recursive:true,force:true});}}
function record(r,id,{deleted=false}={}){if(typeof id!=='string'||!idPattern.test(id))throw Error('注册模板ID无效');const x=(deleted?r.trash:r.records).find(x=>x.id===id);if(!x)throw Error(deleted?'回收站模板不存在':'注册模板不存在或已删除');return x;}
function latest(x){return x.versions.at(-1);}
function item(x,v=latest(x)){return {id:x.id,...v.meta,relativePath:v.meta.category+'/'+v.meta.name,size:v.size,sha256:v.sha256,version:v.version,registered:true,publishedAt:v.publishedAt};}
function listedItem(x,v=latest(x)){const {derivePolicy,layoutPolicy,layoutPolicyRevision,layoutPolicySavedAt,...rest}=item(x,v);return {...rest,...(derivePolicy?.regions?.length?{deriveRegionCount:derivePolicy.regions.length}:{}),layoutPolicyConfigured:!!layoutPolicy,layoutPolicyRevision:layoutPolicyRevision??0,...(layoutPolicySavedAt?{layoutPolicySavedAt}:{})};}
function version(x,meta,sha256,size,note){if(x.versions.length>=100)throw Error('版本数达到100，请管理员归档');const v={version:x.versions.length+1,meta,sha256,size,publishedAt:new Date().toISOString(),note:text(note??'',300)};x.versions.push(v);return item(x,v);}
export async function registered(source){let dir;try{dir=join(await realpath(source),'.template-center');if(!(await lstat(dir)).isDirectory()||await realpath(dir)!==dir)throw Error('注册中心路径异常');}catch(e){if(e.code==='ENOENT')return [];throw e;}return (await readState(dir)).records.map(x=>listedItem(x));}
export const registrationKey=(category,name)=>JSON.stringify([category.trim().normalize('NFKC').toLowerCase(),name.trim().normalize('NFKC').toLowerCase()]);
export async function publish(source,{id,expectedVersion,meta,bytes,note,fieldDefinitions,derivePolicy,uniqueNew=false}){
 const m=metadata(meta);if(!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>limit)throw Error('上传大小须为1字节至25MiB');
 return mutate(source,async(r,dir)=>{let x;if(id){x=record(r,id);if(latest(x).version!==expectedVersion)throw Error('版本冲突，请刷新后重试');if(latest(x).meta.format!==m.format)throw Error('不能变更原模板格式，请新建');}else{if(r.records.length>=1000)throw Error('注册数量达到1000');if(uniqueNew&&r.records.some(row=>{const old=latest(row).meta;return registrationKey(old.category,old.name)===registrationKey(m.category,m.name);}))throw Error('同分类下已有同名注册模板，请改名、调整分类或使用批量替换');x={id:'managed-'+randomUUID(),versions:[]};r.records.push(x);}
 const sha=digest(bytes);
 if(id&&latest(x).sha256===sha&&latest(x).meta.layoutPolicy){
  m.layoutPolicy=latest(x).meta.layoutPolicy;
  m.layoutPolicyRevision=latest(x).meta.layoutPolicyRevision??1;
  m.layoutPolicySavedAt=latest(x).meta.layoutPolicySavedAt;
 }
 if(fieldDefinitions!==undefined)m.fieldDefinitions=normalizeDefinitions(fieldDefinitions);
 else if(id&&latest(x).meta.fieldDefinitions!==undefined){
   if(latest(x).sha256!==sha)throw Error('已配置字段的模板必须在插件详情页重新解析并确认后更新');
   m.fieldDefinitions=latest(x).meta.fieldDefinitions;
 }
 if(derivePolicy!==undefined){
   const policy=normalizeDerivePolicy(derivePolicy,sha);
   if(m.format!=='docx'||policy.regions.length&&(m.fieldDefinitions??[]).length)throw Error('派生策略与模板格式或填充字段冲突');
   if(policy.regions.length)m.derivePolicy=policy;
 }else if(id&&latest(x).meta.derivePolicy){
   if(latest(x).sha256!==sha)throw Error('已审核派生区域的模板替换文件必须重新审核');
   if((m.fieldDefinitions??[]).length)throw Error('派生策略与填充字段冲突，请重新审核');
   m.derivePolicy=normalizeDerivePolicy(latest(x).meta.derivePolicy,sha);
 }
 const objects=await checkedDir(join(dir,'objects')),p=join(objects,sha);try{await object(dir,{sha256:sha,size:bytes.length});}catch(e){if(e.code!=='ENOENT')throw e;const tmp=join(objects,'tmp-'+randomUUID());try{await writeFile(tmp,bytes,{flag:'wx',mode:0o600});await rename(tmp,p);}finally{await rm(tmp,{force:true});}}
 return version(x,m,sha,bytes.length,note);});
}
export async function saveLayoutPolicy(source,{id,expectedVersion,expectedRevision,policy}){
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error('模板版本无效');
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('版式规则修订号无效');
 return mutate(source,async r=>{
  const x=record(r,id),v=latest(x);
  if(v.version!==expectedVersion)throw Error('版本冲突，请刷新后重试');
  if(!['docx','pdf'].includes(v.meta.format))throw Error('仅 DOCX/PDF 模板支持版式规则');
  const revision=v.meta.layoutPolicyRevision??0;
  if(!Number.isSafeInteger(revision)||revision<0)throw Error('版式规则修订号无效');
  if(revision!==expectedRevision)throw Error('版式规则已被其他管理员修改，请重新读取后再保存');
  const reviewed=validateLayoutPolicy(policy,v.sha256);
  v.meta.layoutPolicy=reviewed;
  v.meta.layoutPolicyRevision=revision+1;
  v.meta.layoutPolicySavedAt=new Date().toISOString();
  return item(x,v);
 });
}
export async function getLayoutPolicy(source,{id,expectedVersion}){
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error('模板版本无效');
 const dir=await state(source),x=record(await readState(dir),id),v=latest(x);
 if(v.version!==expectedVersion)throw Error('版本冲突，请刷新后重试');
 const policy=v.meta.layoutPolicy?validateLayoutPolicy(v.meta.layoutPolicy,v.sha256):null;
 const revision=v.meta.layoutPolicyRevision??0;
 if(!Number.isSafeInteger(revision)||revision<0)throw Error('版式规则修订号无效');
 return {id:x.id,version:v.version,sha256:v.sha256,policy,
  revision,savedAt:v.meta.layoutPolicySavedAt??null};
}
export async function history(source,id){const dir=await state(source),x=record(await readState(dir),id);return x.versions.map(v=>({...listedItem(x,v),note:v.note})).reverse();}
async function object(dir,v){if(!hex.test(v.sha256)||v.size>limit)throw Error('资源标识异常');const p=join(dir,'objects',v.sha256),s=await lstat(p);if(!s.isFile()||s.size!==v.size||s.size>limit||await realpath(p)!==p)throw Error('资源文件异常');const bytes=await readFile(p);if(digest(bytes)!==v.sha256)throw Error('资源校验失败');return bytes;}
export async function registeredLoad(source,id){const dir=await state(source),x=record(await readState(dir),id),v=latest(x);return {item:item(x,v),bytes:await object(dir,v),sha256:v.sha256};}
export async function rollback(source,{id,targetVersion,expectedVersion}){return mutate(source,async(r,dir)=>{const x=record(r,id);if(latest(x).version!==expectedVersion)throw Error('版本冲突，请刷新后重试');const v=x.versions.find(v=>v.version===targetVersion);if(!v)throw Error('历史版本不存在');await object(dir,v);return version(x,v.meta,v.sha256,v.size,'回滚至版本 '+targetVersion);});}

// Logical delete is atomic with other writes; never remove shared objects,
// original files, generated documents, or historical versions.
export async function deletedTemplates(source){
 const dir=await state(source),r=await readState(dir);
 return r.trash.map(x=>({...item(x),deletedAt:x.deletedAt,historyCount:x.versions.length})).sort((a,b)=>b.deletedAt.localeCompare(a.deletedAt));
}
function deletionArgs(id,expectedVersion,confirm){
 if(typeof id!=='string'||!idPattern.test(id)||!Number.isSafeInteger(expectedVersion)||expectedVersion<1||confirm!==true)throw Error('模板ID、版本或操作确认无效');
}
export async function deleteTemplate(source,{id,expectedVersion,confirm}){
 deletionArgs(id,expectedVersion,confirm);
 return mutate(source,async r=>{
  const x=record(r,id);
  if(latest(x).version!==expectedVersion)throw Error('版本冲突，请刷新后重试');
  if(r.trash.length>=1000)throw Error('回收站已达1000条，请联系管理员备份归档');
  x.deletedAt=new Date().toISOString();
  // Keep trash outside the active records array. Older readers still see
  // only active templates and preserve the extra top-level data on writes.
  r.records.splice(r.records.indexOf(x),1);r.trash.push(x);
  return {...item(x),deletedAt:x.deletedAt,historyCount:x.versions.length};
 });
}
export async function restoreTemplate(source,{id,expectedVersion,confirm}){
 deletionArgs(id,expectedVersion,confirm);
 return mutate(source,async(r,dir)=>{
  const x=record(r,id,{deleted:true}),v=latest(x);
  if(v.version!==expectedVersion)throw Error('版本冲突，请刷新后重试');
  if(r.records.length>=1000)throw Error('注册数量达到1000');
  if(r.records.some(row=>registrationKey(latest(row).meta.category,latest(row).meta.name)===registrationKey(v.meta.category,v.meta.name)))throw Error('同分类下已有同名注册模板，请先调整现有模板名称或分类再恢复');
  await object(dir,v);
  // Use a fresh identity so a stale pre-delete edit cannot target the
  // restored template. Preserve every version and existing object reference.
  r.trash.splice(r.trash.indexOf(x),1);x.id='managed-'+randomUUID();delete x.deletedAt;r.records.push(x);
  return item(x);
 });
}
