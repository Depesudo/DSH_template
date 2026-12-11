import {createHash} from 'node:crypto';
import {office,officeFormats} from './office.js';
const keyPattern=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
export const advancedTypes=new Set(['xlsx_number','xlsx_date','xlsx_boolean','rows']);
const fieldTypes=new Set(['text','long_text','number','date',...advancedTypes]);
const exactFields=text=>[...new Set([...text.matchAll(/\{\{([A-Za-z_][A-Za-z0-9_]{0,63})\}\}/g)].map(x=>x[1]))];
const clean=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
export async function analyzeBytes(config,format,bytes){
 const sha256=createHash('sha256').update(bytes).digest('hex');
 let report={fields:[],snippets:[],candidates:[],structure:[],partNames:{},preview_limited:false};
 if(['md','txt'].includes(format)){
   const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   report.fields=exactFields(text);
   const lines=text.split(/\r?\n/).map((x,i)=>({text:x.trim(),line:i+1})).filter(x=>x.text);
   report.snippets=lines.slice(0,40).map(x=>({part:'text:'+x.line,text:x.text.slice(0,240)}));
   report.structure=lines.slice(0,80).map(x=>({kind:/^#{1,6}\s/.test(x.text)?'heading':'paragraph',location:'text:line:'+x.line,text:x.text.slice(0,240)}));
   report.preview_limited=lines.length>40;
 }else if(officeFormats.has(format))report=await office(config,format,bytes,undefined,{analysis:true});
 else if(format!=='pdf')throw Error('不支持的模板格式');
 if(report.fields.length>200)throw Error('模板字段超过200个');
 const occupied=new Set(report.fields);
 const suggestions=report.candidates.map(candidate=>{
   let i=1;while(occupied.has('field_'+i))i++;
   const key='field_'+i;occupied.add(key);
   const [part,where]=candidate.id.split('#');
   const loc=where?.startsWith('row:')?'Word 表格行 '+where.split(':')[1]+(where.includes(':cell:')?' / 单元格 '+where.split(':')[3]:' / 右侧空白单元格'):where?.startsWith('paragraph:')?'Word 正文段落 '+where.split(':')[1]+' / 标签后的空白':where?.startsWith('cell:')?(report.partNames?.[part]||part)+' / '+where.split(':')[1]:candidate.id;
   const label=candidate.label;
   // Suggestions do not activate bindings and do not alter existing fields.
   const type=/日期|年月日|截止日|date\b/i.test(label)?'date':/^(?:数量|金额|预算|单价|总价|费用|成本|count|amount|budget)(?:[（(][^）)]{1,12}[）)])?$/i.test(label)?'number':/^(?:项目目标|主要内容|工作内容|情况说明|意见|备注|总结|description|notes)$/i.test(label)?'long_text':'text';
   return {candidate:candidate.id,key,label,type,required:true,instructions:'',location:loc,source:'local_rule'};
 });
 const warnings=[];
 if(format==='pdf')warnings.push('PDF 当前只支持原样复制，不提取文本或表单。');
 if(officeFormats.has(format))warnings.push('仅识别受支持结构；未识别区域、公式、合并目标、动态行和复杂排版不自动填写。');
 if(format==='xlsx')warnings.push('原数字/日期类型仍按文本写入；可显式选择 Excel 原生数值、日期或布尔。公式在 Office/WPS 打开后重算，插件不计算公式。');
 if(report.preview_limited)warnings.push('解析预览或候选数量达到上限，请分模板或人工核对。');
 return {...report,sha256,format,suggestions,warnings,review_schema:1,status:report.fields.length?'fillable':report.candidates.length?'needs_review':'copy_only',content_is_untrusted:true};
}
export function defaultDefinitions(report){
 return report.fields.map(key=>({key,label:key,type:'text',required:true,instructions:''}));
}
export function normalizeDefinitions(definitions){
 if(!Array.isArray(definitions)||definitions.length>200)throw Error('字段定义必须为数组，最多200项');
 const keys=new Set(),locations=new Set();
 return definitions.map(d=>{
   if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!['key','label','type','required','instructions','candidate'].includes(k))||
     typeof d.key!=='string'||!keyPattern.test(d.key)||keys.has(d.key)||!clean(d.label,80)||!d.label.trim()||!fieldTypes.has(d.type)||typeof d.required!=='boolean'||!clean(d.instructions??'',300))throw Error('字段定义无效或字段名重复');
   keys.add(d.key);
   const result={key:d.key,label:d.label.trim(),type:d.type,required:d.required,instructions:(d.instructions??'').trim()};
   if(d.candidate!==undefined){
     if(!clean(d.candidate,180)||!d.candidate||locations.has(d.candidate)||locations.size>=80)throw Error('候选区域无效或重复');
     locations.add(d.candidate);result.candidate=d.candidate;
   }
   return result;
 });
}
export function validateDefinitions(report,definitions){
 const defs=normalizeDefinitions(definitions),expected=new Set(report.fields),locations=new Set(report.candidates.map(c=>c.id));
 for(const d of defs){
   if(d.candidate!==undefined){
     if(expected.has(d.key)||!locations.has(d.candidate))throw Error('字段绑定与模板解析结果不一致');
   }else if(!expected.delete(d.key))throw Error('字段定义包含不存在的占位符');
   if(d.type.startsWith('xlsx_')&&(report.format!=='xlsx'||!d.candidate&&!(report.nativeFields??[]).includes(d.key)))throw Error('Excel 原生字段仅适用于独占完整单元格的标记或已确认空白位置');
   if(d.type==='rows'&&(!d.required||d.candidate||!['docx','xlsx'].includes(report.format)||(report.repeatFields??[]).filter(r=>r.key===d.key).length!==1))throw Error('动态行字段必须绑定唯一受支持的整行标记');
 }
 // A candidate must never use an existing placeholder name (including one already removed).
 if(expected.size||defs.some(d=>d.candidate&&report.fields.includes(d.key)))throw Error('字段定义遗漏原占位符或字段名冲突');
 return defs;
}
export function bindingsFor(defs){return Object.fromEntries(defs.filter(d=>d.candidate).map(d=>[d.candidate,d.key]));}
export function valuesFor(defs,values){
 if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(k=>!defs.some(d=>d.key===k)))throw Error('字段值包含未知字段');
 const result=Object.create(null);
 for(const d of defs){
   const v=Object.hasOwn(values,d.key)?values[d.key]:undefined;
   if(v===undefined&&!d.required){result[d.key]='';continue;}
   if(typeof v!=='string'||v.length>100000||(d.required&&!v.trim()))throw Error('缺少或无效必填字段: '+d.key);
   if(v.trim()&&['number','xlsx_number'].includes(d.type)&&(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v.trim())||!Number.isFinite(Number(v))))throw Error('数字字段格式无效: '+d.key);
   if(v.trim()&&['date','xlsx_date'].includes(d.type)){
     const date=v.trim();let valid=false;
     try{valid=/^\d{4}-\d{2}-\d{2}$/.test(date)&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;}catch{}
     if(!valid)throw Error('日期字段须为有效 YYYY-MM-DD: '+d.key);
   }
   if(d.type==='xlsx_boolean'&&v.trim()&&!['true','false'].includes(v.trim()))throw Error('Excel 布尔字段须为 true 或 false: '+d.key);
   if(d.type==='rows'){
     let rows;try{rows=JSON.parse(v);}catch{throw Error('动态行字段须为 JSON 二维字符串数组: '+d.key);}
     if(!Array.isArray(rows)||rows.length<1||rows.length>100||rows.some(r=>!Array.isArray(r)||r.length<2||r.length>20||r.some(x=>typeof x!=='string'||x.length>5000)))throw Error('动态行数量或数据无效: '+d.key);
   }
   result[d.key]=v;
 }
 return result;
}
export function sameKeys(a,b){return a.length===b.length&&a.every(x=>b.includes(x));}
