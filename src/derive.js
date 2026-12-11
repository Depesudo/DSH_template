// A version-bound administrator whitelist, not model-authored edit authority.
const hex=/^[a-f0-9]{64}$/;
const location=/^word\/document\.xml#paragraph:[1-9][0-9]{0,6}$/;
const clean=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const record=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
export function normalizeDerivePolicy(policy,sha256){
 if(!record(policy,['schema','sha256','regions'])||policy.schema!==1||typeof policy.sha256!=='string'||!hex.test(policy.sha256)||policy.sha256!==sha256||!Array.isArray(policy.regions)||policy.regions.length>80)throw Error('派生区域审核与源文件哈希不一致');
 const seen=new Set();
 const regions=policy.regions.map(r=>{
  if(!record(r,['location','sourceSha256','label','instructions'])||typeof r.location!=='string'||!location.test(r.location)||seen.has(r.location)||typeof r.sourceSha256!=='string'||!hex.test(r.sourceSha256)||!clean(r.label,80)||!r.label.trim()||!clean(r.instructions??'',300))throw Error('派生区域无效或重复');
  seen.add(r.location);return {location:r.location,sourceSha256:r.sourceSha256,label:r.label.trim(),instructions:(r.instructions??'').trim()};
 });
 regions.sort((a,b)=>Number(a.location.split(':').at(-1))-Number(b.location.split(':').at(-1)));
 return {schema:1,sha256,regions};
}
export function validateDerivePolicy(report,policy,definitions=[]){
 const normalized=normalizeDerivePolicy(policy,report.sha256);
 if(report.format!=='docx')throw Error('仅 DOCX 支持文档派生');
 if(!normalized.regions.length)return normalized;
 if(report.derive_protected||report.fields.length||definitions.length)throw Error('受保护文档或已配置填充字段的模板不能同时启用派生模式');
 const allowed=new Map((report.deriveCandidates??[]).map(r=>[r.location,r.sourceSha256]));
 if(normalized.regions.some(r=>allowed.get(r.location)!==r.sourceSha256))throw Error('派生区域不是当前文件的可安全编辑位置');
 return normalized;
}
export function validateEdits(policy,edits){
 if(!policy?.regions?.length||!Array.isArray(edits)||edits.length!==policy.regions.length)throw Error('必须逐项提供全部已审核派生区域的替换内容');
 const allowed=new Map(policy.regions.map(r=>[r.location,r.sourceSha256])),seen=new Set();
 let total=0;
 return edits.map(e=>{
  if(!record(e,['location','sourceSha256','text'])||typeof e.location!=='string'||!allowed.has(e.location)||seen.has(e.location)||e.sourceSha256!==allowed.get(e.location)||typeof e.text!=='string'||!e.text.trim()||e.text.length>10000||/[\x00-\x1f\x7f\uFFFE\uFFFF]/.test(e.text)||/\{\{[A-Za-z_][A-Za-z_0-9]{0,63}\}\}/.test(e.text))throw Error('派生区域、原文哈希或替换文本无效；只允许已审核位置的非空单段文本');
  seen.add(e.location);total+=e.text.length;if(total>200000)throw Error('派生内容超限');
  return {location:e.location,sourceSha256:e.sourceSha256,text:e.text};
 });
}
