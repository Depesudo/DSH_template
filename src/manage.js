// The DSH Connection exact Fetch registry admits only owner peers before this
// handler is called. Do not expose this handler through an anonymous web route
// or as a model tool. The current plugin config, never a client-supplied path,
// is the authority for the template library.
import {createHash} from 'node:crypto';
import {roots,scan,load,analyzeTemplate} from './core.js';
import {publish,history,rollback,registeredLoad,registered,deletedTemplates,deleteTemplate,restoreTemplate,saveLayoutPolicy,getLayoutPolicy} from './registry.js';
import {health} from './health.js';
import {analyzeBytes,defaultDefinitions,validateDefinitions,sameKeys} from './analysis.js';
import {pdfSkeleton} from './pdf-skeleton.js';
import {layoutEvidence} from './layout-evidence.js';
import {layoutCorrection} from './layout-correction.js';
import {validateDerivePolicy} from './derive.js';
import {analyzeTemplateFamily,listTemplateFamilies,getTemplateFamily,saveTemplateFamily} from './family.js';

export const MANAGEMENT_PATH='/api/dsh-template-center/manage';
const FILE_LIMIT=25*1024*1024;
const BODY_LIMIT=36*1024*1024;
const PAGE_SIZE=50; // Legacy list clients retain their existing pagination.
const CATEGORY_PAGE_SIZE=12;
const BROWSE_PAGE_SIZE=20;
const formats=new Set(['docx','xlsx','pptx','pdf','md','txt']);
const validId=id=>typeof id==='string'&&(/^[a-f0-9]{64}$/.test(id)||/^managed-[a-f0-9-]{36}$/.test(id));
const managedId=id=>validId(id)&&id.startsWith('managed-');
const positive=n=>Number.isSafeInteger(n)&&n>0;
const own=(o,k)=>Object.hasOwn(o,k);
function record(value,allowed){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))throw Error('请求参数无效');
  return value;
}
function validateText(value,max,required=false){
  if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw Error('文本参数无效');
  return value;
}
function json(value,status=200){return Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});}
async function readBody(request){
  const contentType=request.headers.get('content-type')?.split(';',1)[0]?.trim().toLowerCase();
  const length=request.headers.get('content-length');
  if(contentType!=='application/json'||(length!==null&&(!/^\d+$/.test(length)||Number(length)>BODY_LIMIT))||!request.body)throw Error('请求格式或大小无效');
  const reader=request.body.getReader();
  let size=0,parts=[];
  try{
    for(;;){
      request.signal.throwIfAborted();
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>BODY_LIMIT){await reader.cancel();throw Error('请求超过36MiB');}
      parts.push(Buffer.from(value));
    }
  }finally{reader.releaseLock();}
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
function fileBytes(data){
  if(typeof data!=='string'||!data.length||data.length>4*Math.ceil(FILE_LIMIT/3)||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw Error('文件数据无效或超过25MiB');
  const bytes=Buffer.from(data,'base64');
  if(!bytes.length||bytes.length>FILE_LIMIT||bytes.toString('base64')!==data)throw Error('文件数据无效或超过25MiB');
  return bytes;
}
function keyFor({source,output}){
  return createHash('sha256').update(JSON.stringify([source,output])).digest('hex');
}
export function createManagementHandler(config){
  return async request=>{
    if(request.method!=='POST')return json({error:'仅支持POST'},405);
    try{
      const b=await readBody(request);
      if(!b||typeof b!=='object'||Array.isArray(b))throw Error('请求参数无效');
      if(b.action==='health'){
        record(b,['action']);
        return json(await health(config));
      }
      const dirs=await roots(config),library=keyFor(dirs),source=dirs.source;
      request.signal.throwIfAborted();
      // Snapshot only managed records, not a scan of raw folder files. Bounded by the registry limit (1000).
      if(b.action==='batch-candidates'){
        record(b,['action']);
        const items=await registered(source);
        request.signal.throwIfAborted();
        return json({library,items});
      }
      if(b.action==='list'){
        record(b,['action','query','format','offset','view','category','sourceType']);
        const q=validateText(b.query??'',500).trim().toLowerCase().split(/\s+/).filter(Boolean);
        const format=b.format??'',category=validateText(b.category??'',1024),sourceType=b.sourceType??'';
        if(format!==''&&!formats.has(format))throw Error('格式筛选无效');
        if(!['','registered','folder'].includes(sourceType))throw Error('模板来源筛选无效');
        const view=own(b,'view')?b.view:undefined;
        if(view!==undefined&&!['categories','items'].includes(view))throw Error('模板浏览方式无效');
        if(view==='categories'&&category!=='')throw Error('分类概览不能指定单个分类');
        const offset=b.offset??0;
        if(!Number.isSafeInteger(offset)||offset<0||offset>6000)throw Error('分页参数无效');
        // Group and filter across the ENTIRE current library, never a single
        // page. All metadata comes from the configured root, not client paths.
        const snapshot=await scan(source);
        request.signal.throwIfAborted();
        const rows=snapshot.filter(t=>(!category||t.category===category)&&(!format||t.format===format)&&
          (!sourceType||(sourceType==='registered'?t.registered===true:t.registered!==true))&&
          q.every(word=>[t.name,t.category,t.relativePath,t.description??'',...(t.aliases??[]),...(t.fieldDefinitions??[]).map(d=>d.label)].join(' ').toLowerCase().includes(word)));
        const common={library,template_dir:source,output_dir:dirs.output,total:rows.length};
        const pageOffset=(n,size)=>Math.min(offset,Math.max(0,Math.floor((n-1)/size)*size));
        if(view==='categories'){
          const grouped=new Map();
          for(const t of rows){
            let group=grouped.get(t.category);
            if(!group){group={category:t.category,count:0,registered:0,folder:0};grouped.set(t.category,group);}
            group.count++;group[t.registered?'registered':'folder']++;
          }
          const categories=[...grouped.values()].sort((a,b)=>a.category.localeCompare(b.category)||(a.category<b.category?-1:a.category>b.category?1:0));
          const start=pageOffset(categories.length,CATEGORY_PAGE_SIZE);
          // Summary only: no template rows or full template data until opened.
          return json({...common,view,category_total:categories.length,library_total:snapshot.length,offset:start,page_size:CATEGORY_PAGE_SIZE,categories:categories.slice(start,start+CATEGORY_PAGE_SIZE),items:[]});
        }
        if(view==='items'){
          const start=pageOffset(rows.length,BROWSE_PAGE_SIZE);
          return json({...common,view,category,library_total:snapshot.length,offset:start,page_size:BROWSE_PAGE_SIZE,items:rows.slice(start,start+BROWSE_PAGE_SIZE)});
        }
        return json({...common,offset,page_size:PAGE_SIZE,items:rows.slice(offset,offset+PAGE_SIZE)});
      }
      // Never apply a stale page's write to a newly selected library.
      if(b.library!==library)throw Error('模板目录已变化，请刷新模板列表后重试');
      switch(b.action){
        case 'layout-correct-preview':{
          record(b,['action','library','name','data']);
          const name=validateText(b.name,180,true);
          if(!/\.docx$/i.test(name))throw Error('受控格式修正仅支持 DOCX');
          const bytes=fileBytes(b.data);if(bytes.length>10*1024*1024)throw Error('DOCX 超过10MiB');
          return json(await layoutCorrection(config,bytes));
        }
        case 'layout-correct':{
          record(b,['action','library','name','data','policy','confirm']);
          if(b.confirm!==true||!b.policy||typeof b.policy!=='object'||Array.isArray(b.policy))throw Error('必须提供审核规则并由管理员明确确认受控修正');
          const name=validateText(b.name,180,true);
          if(!/\.docx$/i.test(name))throw Error('受控格式修正仅支持 DOCX');
          const bytes=fileBytes(b.data);if(bytes.length>10*1024*1024)throw Error('DOCX 超过10MiB');
          const result=await layoutCorrection(config,bytes,b.policy);
          request.signal.throwIfAborted();
          return json({name:name.replace(/\.docx$/i,'')+'-corrected.docx',data:result.bytes.toString('base64'),report:result.report,registered:false,visual_review_required:true});
        }
        case 'layout-policy-get':{
          record(b,['action','library','id','expectedVersion']);
          if(!managedId(b.id)||!positive(b.expectedVersion))throw Error('注册模板或版本无效');
          return json(await getLayoutPolicy(source,b));
        }
        case 'layout-policy-save':{
          record(b,['action','library','id','expectedVersion','expectedRevision','policy','confirm']);
          if(!managedId(b.id)||!positive(b.expectedVersion)||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0||b.confirm!==true||
             !b.policy||typeof b.policy!=='object'||Array.isArray(b.policy))throw Error('保存版式规则必须指定模板版本、当前规则修订号、审核规则并由管理员明确确认');
          request.signal.throwIfAborted();
          return json(await saveLayoutPolicy(source,b));
        }
        case 'family-list':{
          record(b,['action','library']);
          return json({families:await listTemplateFamilies(source)});
        }
        case 'family-get':{
          record(b,['action','library','id']);
          return json(await getTemplateFamily(source,{id:b.id}));
        }
        case 'family-analyze':{
          record(b,['action','library','members','preset']);
          const result=await analyzeTemplateFamily(config,source,{members:b.members,preset:b.preset});
          request.signal.throwIfAborted();
          return json(result);
        }
        case 'family-save':{
          record(b,['action','library','id','name','description','preset','members','analysisId','sections','exceptions','expectedRevision','confirm']);
          const result=await saveTemplateFamily(config,source,b);
          request.signal.throwIfAborted();
          return json(result);
        }
        case 'layout-preview':
        case 'layout-verify':{
          const verifying=b.action==='layout-verify';
          record(b,verifying?['action','library','sourceName','sourceData','outputName','outputData','policy']:['action','library','sourceName','sourceData','outputName','outputData']);
          const sourceName=validateText(b.sourceName,180,true),outputName=validateText(b.outputName,180,true);
          const sourceData=fileBytes(b.sourceData),outputData=fileBytes(b.outputData);
          if(sourceData.length>10*1024*1024||outputData.length>10*1024*1024)throw Error('版式验证文件各不得超过10MiB');
          const result=await layoutEvidence(config,sourceData,sourceName,outputData,outputName,verifying?b.policy:undefined,{includeVisual:true});
          request.signal.throwIfAborted();
          return json(result);
        }
        case 'pdf-skeleton-preview':
        case 'pdf-skeleton-generate':{
          const generating=b.action==='pdf-skeleton-generate';
          record(b,generating?['action','library','data','review']:['action','library','data']);
          if(generating&&(!b.review||b.review.confirm!==true))throw Error('请管理员明确审核 PDF 区域');
          const result=await pdfSkeleton(config,fileBytes(b.data),generating?b.review:undefined);
          request.signal.throwIfAborted();
          if(!generating)return json(result);
          const report=await analyzeBytes(config,'docx',result);
          return json({name:'pdf-skeleton.docx',data:result.toString('base64'),sha256:report.sha256,fields:report.fields,visual_review_required:true,registered:false});
        }
        case 'analyze-upload':{
          record(b,['action','library','name','data']);
          const name=validateText(b.name,180,true),format=name.split('.').at(-1).toLowerCase();
          if(!formats.has(format))throw Error('模板格式无效');
          const report=await analyzeBytes(config,format,fileBytes(b.data));
          request.signal.throwIfAborted();
          return json({...report,fieldDefinitions:defaultDefinitions(report)});
        }
        case 'analyze-existing':{
          record(b,['action','library','id','expectedVersion']);
          if(!managedId(b.id)||!positive(b.expectedVersion))throw Error('注册模板或版本无效');
          const current=await registeredLoad(source,b.id);
          if(current.item.version!==b.expectedVersion)throw Error('版本冲突，请刷新后重试');
          const report=await analyzeBytes(config,current.item.format,current.bytes);
          request.signal.throwIfAborted();
          const fieldDefinitions=current.item.fieldDefinitions===undefined?defaultDefinitions(report):validateDefinitions(report,current.item.fieldDefinitions);
          return json({...report,fieldDefinitions,...(current.item.derivePolicy?{derivePolicy:validateDerivePolicy(report,current.item.derivePolicy,fieldDefinitions)}:{})});
        }
        case 'history':
          record(b,['action','library','id']);
          if(!managedId(b.id))throw Error('注册模板ID无效');
          return json(await history(source,b.id));
        case 'download':{
          record(b,['action','library','id','expectedVersion']);
          if(!validId(b.id))throw Error('模板ID无效');
          const result=await load(source,b.id);
          if(result.item.registered&&result.item.version!==b.expectedVersion)throw Error('模板版本已变化，请刷新');
          return json({name:result.item.name,data:result.bytes.toString('base64')});
        }
        case 'batch-add':
        case 'publish':{
          record(b,['action','library','id','expectedVersion','meta','data','note','analysisSha','fieldDefinitions','confirmFieldChange','derivePolicy','confirmDerive']);
          record(b.meta,['name','category','aliases','description']);
          const newOnly=b.action==='batch-add';
          if(newOnly&&(own(b,'derivePolicy')||own(b,'confirmDerive')||own(b,'id')||own(b,'expectedVersion')||own(b,'confirmFieldChange')||!own(b,'fieldDefinitions')||!own(b,'analysisSha')))throw Error('批量新增必须确认解析字段，且不能指定现有模板或版本');
          const note=validateText(b.note??'',300);
          let bytes,current;
          if(own(b,'confirmFieldChange')&&typeof b.confirmFieldChange!=='boolean')throw Error('字段变化确认无效');
          if(own(b,'confirmDerive')&&b.confirmDerive!==true||own(b,'derivePolicy')&&b.confirmDerive!==true||own(b,'confirmDerive')&&!own(b,'derivePolicy'))throw Error('派生区域必须由管理员明确确认');
          if(own(b,'id')){
            if(!managedId(b.id)||!positive(b.expectedVersion))throw Error('注册模板或版本无效');
            current=await registeredLoad(source,b.id);
            if(current.item.version!==b.expectedVersion)throw Error('版本冲突，请刷新后重试');
            bytes=own(b,'data')?fileBytes(b.data):current.bytes;
          }else{
            if(own(b,'expectedVersion'))throw Error('新模板不可指定旧版本');
            bytes=fileBytes(b.data);
          }
          const name=validateText(b.meta.name,180,true),format=name.split('.').at(-1).toLowerCase();
          if(!formats.has(format)||current&&current.item.format!==format)throw Error('不能变更原模板格式，请新建');
          const next=await analyzeBytes(config,format,bytes);
          let definitions;
          if(own(b,'fieldDefinitions')){
            if(b.analysisSha!==next.sha256)throw Error('文件与解析预览不一致，请重新解析');
            definitions=validateDefinitions(next,b.fieldDefinitions);
          }else if(own(b,'analysisSha'))throw Error('缺少字段定义');
          if(current){
            let before;
            if(current.sha256===next.sha256)before=next;
            else{
              try{before=await analyzeBytes(config,current.item.format,current.bytes);}
              catch{if(b.confirmFieldChange!==true||definitions===undefined)throw Error('旧版解析失败，必须在编辑页重新确认字段后发布');}
            }
            const oldDefs=before?(current.item.fieldDefinitions===undefined?defaultDefinitions(before):validateDefinitions(before,current.item.fieldDefinitions)):[];
            if(definitions===undefined){
              if(current.sha256!==next.sha256&&oldDefs.some(d=>d.candidate))throw Error('已映射空白区域的模板必须在编辑页重新解析确认');
              if(before&&!sameKeys(before.fields,next.fields))throw Error('占位符发生变化，请在编辑页核对字段并确认后发布');
              if(current.item.fieldDefinitions!==undefined)definitions=validateDefinitions(next,current.item.fieldDefinitions);
            }
            const effective=definitions??defaultDefinitions(next);
            const changed=!before||!sameKeys(oldDefs.map(d=>d.key),effective.map(d=>d.key))||
              JSON.stringify(oldDefs.map(d=>[d.key,d.candidate??null,d.type,d.required]).sort())!==JSON.stringify(effective.map(d=>[d.key,d.candidate??null,d.type,d.required]).sort());
            if(changed&&b.confirmFieldChange!==true)throw Error('字段或填写规则发生变化，需要管理员确认');
          }
          let derivePolicy;
          if(own(b,'derivePolicy')){
            if(b.analysisSha!==next.sha256||definitions===undefined)throw Error('派生区域必须与当前解析预览及字段审核一致');
            derivePolicy=validateDerivePolicy(next,b.derivePolicy,definitions);
          }else if(current?.item.derivePolicy){
            if(current.sha256!==next.sha256)throw Error('已审核派生区域的模板必须重新解析、确认区域后替换');
            validateDerivePolicy(next,current.item.derivePolicy,definitions??current.item.fieldDefinitions??defaultDefinitions(next));
          }
          request.signal.throwIfAborted();
          return json(await publish(source,{id:b.id,expectedVersion:b.expectedVersion,meta:b.meta,bytes,note,fieldDefinitions:definitions,derivePolicy,uniqueNew:newOnly}));
        }
        case 'trash':
          record(b,['action','library']);
          return json({library,items:await deletedTemplates(source)});
        case 'delete':
        case 'restore-deleted':
          record(b,['action','library','id','expectedVersion','confirm']);
          if(!managedId(b.id)||!positive(b.expectedVersion)||b.confirm!==true)throw Error('仅允许对已注册模板执行已确认的删除或恢复');
          request.signal.throwIfAborted();
          return json(await (b.action==='delete'?deleteTemplate:restoreTemplate)(source,b));
        case 'rollback':
          record(b,['action','library','id','targetVersion','expectedVersion']);
          if(!managedId(b.id)||!positive(b.targetVersion)||!positive(b.expectedVersion)||b.targetVersion>=b.expectedVersion)throw Error('回退版本无效');
          request.signal.throwIfAborted();
          return json(await rollback(source,b));
        default:throw Error('未知管理操作');
      }
    }catch(error){return json({error:String(error?.message??error).slice(0,500)},400);}
  };
}
export function registerManagement(ctx,config){
  // The tools-only/CLI composition remains usable without Connection.
  // Cordis injection owns registration lifetime, including disable/uninstall.
  if(typeof ctx.inject!=='function')return;
  ctx.inject(['connection'],host=>{
    if(typeof host.connection?.fetch?.register!=='function')return;
    host.effect(()=>host.connection.fetch.register({
      path:MANAGEMENT_PATH,methods:['POST'],requestBody:'streaming',
      fetch:createManagementHandler(config),
    }));
  });
}
