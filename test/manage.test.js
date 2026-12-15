import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {publish,registeredLoad} from '../src/registry.js';
import {createManagementHandler,MANAGEMENT_PATH} from '../src/manage.js';

async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'template-management-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const config={templateDir:join(dir,'templates'),outputDir:join(dir,'output'),pythonPath:''};
  const handler=createManagementHandler(config);
  async function call(payload,status=200){
    const response=await handler(new Request('http://fixture'+MANAGEMENT_PATH,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}));
    assert.equal(response.status,status);
    assert.equal(response.headers.get('cache-control'),'no-store');
    return response.json();
  }
  return {dir,config,handler,call};
}
const meta={name:'meeting.md',category:'office',description:'meeting note',aliases:['minutes']};
const data=Buffer.from('{{topic}}').toString('base64');
test('integrated management lists configured directories, publishes, updates metadata, downloads and rolls back',async t=>{
  const {config,call}=await fixture(t);
  const initial=await call({action:'list'});
  assert.equal(initial.template_dir,await realpath(config.templateDir));
  assert.equal(initial.output_dir,await realpath(config.outputDir));
  assert.equal(initial.total,0);
  const library=initial.library;
  const first=await call({action:'publish',library,meta,data,note:'v1'});
  assert.equal(first.version,1);
  const found=await call({action:'list',query:'minutes',format:'md'});
  assert.equal(found.total,1);assert.equal(found.items[0].id,first.id);
  const second=await call({action:'publish',library,id:first.id,expectedVersion:1,meta:{...meta,category:'research'},note:'metadata only'});
  assert.equal(second.version,2);assert.equal(second.sha256,first.sha256);
  const downloaded=await call({action:'download',library,id:first.id,expectedVersion:2});
  assert.equal(downloaded.data,data);
  const history=await call({action:'history',library,id:first.id});
  assert.deepEqual(history.map(v=>v.version),[2,1]);
  const third=await call({action:'rollback',library,id:first.id,expectedVersion:2,targetVersion:1});
  assert.equal(third.version,3);assert.equal(third.category,'office');
  assert.equal((await call({action:'history',library,id:first.id})).length,3);
  assert.equal((await call({action:'health'})).core_ready,true);
});
test('reject stale library, stale version, arbitrary paths, invalid file data and unsupported actions',async t=>{
  const {dir,config,call}=await fixture(t);
  const {library}=await call({action:'list'});
  const first=await call({action:'publish',library,meta,data});
  for(const request of [
    {action:'publish',library,meta,data:'not base64'},
    {action:'publish',library,meta:{...meta,name:'../unsafe.md'},data},
    {action:'publish',library,id:first.id,expectedVersion:9,meta,data},
    {action:'download',library,id:first.id,expectedVersion:9},
    {action:'download',library,id:'../secret'},
    {action:'list',templateDir:dir},
    {action:'delete',library,id:first.id},
  ])assert.equal(typeof (await call(request,400)).error,'string');
  config.templateDir=join(dir,'other-library');
  assert.match((await call({action:'publish',library,meta,data},400)).error,/目录已变化/);
  assert.equal((await call({action:'list'})).total,0);
  config.templateDir=join(dir,'templates');
  assert.equal((await call({action:'history',library,id:first.id})).length,1);
});
test('direct folder templates can be found and downloaded without modification; list is paginated',async t=>{
  const {config,call}=await fixture(t);
  await mkdir(config.templateDir,{recursive:true});
  for(let n=0;n<51;n++)await writeFile(join(config.templateDir,'item-'+n+'.txt'),'source');
  const first=await call({action:'list'});
  assert.equal(first.total,51);assert.equal(first.items.length,50);
  const second=await call({action:'list',offset:50});
  assert.equal(second.items.length,1);
  const item=second.items[0];
  const file=await call({action:'download',library:first.library,id:item.id});
  assert.equal(Buffer.from(file.data,'base64').toString(),'source');
  assert.equal(await readFile(join(config.templateDir,item.name),'utf8'),'source');
});
test('reject non-POST, malformed JSON, unsupported content type and oversized declarations',async t=>{
  const {handler}=await fixture(t);
  const url='http://fixture'+MANAGEMENT_PATH;
  assert.equal((await handler(new Request(url))).status,405);
  for(const init of [
    {headers:{'content-type':'text/plain'},body:'{}'},
    {headers:{'content-type':'application/json'},body:'{'},
    {headers:{'content-type':'application/json','content-length':String(37*1024*1024)},body:'{}'},
  ])assert.equal((await handler(new Request(url,{method:'POST',...init}))).status,400);
});

test('batch snapshot excludes raw files and each publish protects the target version and library',async t=>{
  const {config,call}=await fixture(t);
  const {library}=await call({action:'list'});
  await writeFile(join(config.templateDir,'raw.md'),'untouched');
  const a=await call({action:'publish',library,meta,data});
  const b=await call({action:'publish',library,meta:{...meta,name:'other.md',category:'other'},data});
  const snapshot=await call({action:'batch-candidates'});
  assert.equal(snapshot.library,library);
  assert.deepEqual(snapshot.items.map(x=>x.id),[a.id,b.id]);
  assert.equal((await call({action:'batch-candidates',path:'/any'},400)).error,'请求参数无效');
  const newData=Buffer.from('revised {{topic}}').toString('base64');
  const updated=await call({action:'publish',library,id:a.id,expectedVersion:a.version,meta,data:newData,note:'batch'});
  assert.equal(updated.version,2);
  assert.match((await call({action:'publish',library,id:a.id,expectedVersion:a.version,meta,data:newData},400)).error,/版本冲突/);
  const otherMeta={...meta,name:'other.md',category:'other'};
  const second=await call({action:'publish',library,id:b.id,expectedVersion:b.version,meta:otherMeta,data:newData,note:'batch'});
  assert.equal(second.version,2);
  assert.deepEqual((await call({action:'history',library,id:a.id})).map(x=>x.version),[2,1]);
  assert.equal(await readFile(join(config.templateDir,'raw.md'),'utf8'),'untouched');
  config.outputDir=join(config.outputDir,'new-output');
  // Use a different non-overlapping output path; the old snapshot cannot write.
  config.outputDir=join(config.templateDir,'..','output-next');
  assert.match((await call({action:'publish',library,id:b.id,expectedVersion:2,meta:otherMeta,data:newData},400)).error,/目录已变化/);
});


test('batch-add requires reviewed analysis, preserves new version 1, rejects duplicates under the registry lock and leaves original records intact',async t=>{
 const {config,call}=await fixture(t);
 const {library}=await call({action:'list'});
 const first=await call({action:'publish',library,meta,data});
 const bytes=Buffer.from('Project: {{project}}').toString('base64');
 const preview=await call({action:'analyze-upload',library,name:'proposal.md',data:bytes});
 assert.deepEqual(preview.fields,['project']);
 const defs=[{...preview.fieldDefinitions[0],label:'Project name',type:'text',required:true}];
 const payload={action:'batch-add',library,meta:{name:'proposal.md',category:'research',aliases:['proposal'],description:'new'},data:bytes,analysisSha:preview.sha256,fieldDefinitions:defs,note:'batch'};
 assert.match((await call({...payload,id:first.id},400)).error,/不能指定/);
 const {fieldDefinitions,...without}=payload;
 assert.match((await call(without,400)).error,/确认解析/);
 assert.match((await call({...payload,analysisSha:'invalid'},400)).error,/不一致/);
 assert.match((await call({...payload,fieldDefinitions:[]},400)).error,/遗漏/);
 const v=await call(payload);assert.equal(v.version,1);assert.deepEqual(v.fieldDefinitions,defs);
 assert.match((await call({...payload,meta:{...payload.meta,name:'PROPOSAL.md',category:'Research'}},400)).error,/同名/);
 assert.equal((await call({action:'history',library,id:first.id})).length,1);
 assert.equal((await call({action:'history',library,id:v.id})).length,1);
 const {detail,generate}=await import('../src/core.js');
 const d=await detail(config,v.id);
 const out=await generate(config,{id:v.id,sha256:d.sha256,version:1,values:{project:'A'}});
 assert.equal(await readFile(out.path,'utf8'),'Project: A');
 const other=await call({...payload,meta:{...payload.meta,category:'office'}});
 assert.notEqual(other.id,v.id);assert.equal(other.version,1);
 config.outputDir=join(config.templateDir,'..','output-new');
 assert.match((await call(payload,400)).error,/目录已变化/);
});

test('registered delete and restore protect library, version, confirmation, original files and history',async t=>{
 const {config,call}=await fixture(t),{library}=await call({action:'list'});
 await writeFile(join(config.templateDir,'raw.md'),'original source');
 await writeFile(join(config.outputDir,'generated.md'),'generated output');
 const raw=(await call({action:'list'})).items.find(x=>x.name==='raw.md');
 const first=await call({action:'publish',library,meta,data});
 const same=await call({action:'publish',library,meta:{...meta,name:'second.md'},data});
 const second=await call({action:'publish',library,id:first.id,expectedVersion:1,meta,data});
 const request={action:'delete',library,id:first.id,expectedVersion:second.version,confirm:true};
 for(const bad of [{...request,id:raw.id},{...request,confirm:false},{...request,expectedVersion:1},{...request,library:'wrong'},{...request,path:'/tmp'}])await call(bad,400);
 assert.equal((await call(request)).historyCount,2);
 assert.equal((await call({action:'list'})).items.some(x=>x.id===first.id),false);
 assert.equal((await call({action:'batch-candidates'})).items.some(x=>x.id===first.id),false);
 assert.equal((await call({action:'download',library,id:same.id,expectedVersion:1})).data,data);
 await call({action:'download',library,id:first.id,expectedVersion:2},400);
 await call({action:'history',library,id:first.id},400);
 await call({action:'publish',library,id:first.id,expectedVersion:2,meta,data},400);
 await call(request,400);
 const trashed=await call({action:'trash',library});assert.equal(trashed.items.length,1);assert.equal(trashed.items[0].historyCount,2);
 const conflict=await call({action:'publish',library,meta,data});
 const restore={...request,action:'restore-deleted'};
 assert.match((await call(restore,400)).error,/同名/);
 await call({...request,id:conflict.id,expectedVersion:1});
 const restored=await call(restore);assert.notEqual(restored.id,first.id);assert.equal(restored.version,2);
 assert.deepEqual((await call({action:'history',library,id:restored.id})).map(v=>v.version),[2,1]);
 assert.equal((await call({action:'download',library,id:restored.id,expectedVersion:2})).data,data);
 await call(restore,400);await call(request,400);
 assert.equal(await readFile(join(config.templateDir,'raw.md'),'utf8'),'original source');
 assert.equal(await readFile(join(config.outputDir,'generated.md'),'utf8'),'generated output');
});


test('category overview returns summaries only and filters the entire active library before paging',async t=>{
 const {config,call}=await fixture(t),{library}=await call({action:'list'});
 await mkdir(join(config.templateDir,'研发'),{recursive:true});
 for(let n=0;n<25;n++)await writeFile(join(config.templateDir,'研发','raw-'+String(n).padStart(2,'0')+'.txt'),'raw source');
 await mkdir(join(config.templateDir,'研发管理'),{recursive:true});
 await writeFile(join(config.templateDir,'研发管理','other.txt'),'different category');
 await writeFile(join(config.templateDir,'root.txt'),'uncategorized');
 const managed=await call({action:'publish',library,meta:{...meta,category:'研发',aliases:['会议别名']},data});
 const finance=await call({action:'publish',library,meta:{...meta,category:'财务',name:'budget.md'},data});
 const removed=await call({action:'publish',library,meta:{...meta,category:'回收站测试',name:'removed.md'},data});
 await call({action:'delete',library,id:removed.id,expectedVersion:1,confirm:true});
 for(let n=0;n<13;n++){
  const dir=join(config.templateDir,'category-'+String(n).padStart(2,'0'));await mkdir(dir);
  await writeFile(join(dir,'example.md'),'extra');
 }
 const summary=await call({action:'list',view:'categories'});
 assert.equal(summary.library,library);assert.equal(summary.total,42);assert.equal(summary.library_total,42);
 assert.equal(summary.category_total,17);assert.equal(summary.categories.length,12);assert.equal(summary.page_size,12);assert.deepEqual(summary.items,[]);
 const next=await call({action:'list',view:'categories',offset:12});
 assert.equal(next.categories.length,5);assert.deepEqual(next.items,[]);
 const categories=[...summary.categories,...next.categories];
 assert.equal(new Set(categories.map(x=>x.category)).size,17);
 assert.equal(categories.reduce((sum,x)=>sum+x.count,0),42);
 assert.deepEqual(categories.find(x=>x.category==='研发'),{category:'研发',count:26,registered:1,folder:25});
 assert.deepEqual(categories.find(x=>x.category==='未分类'),{category:'未分类',count:1,registered:0,folder:1});
 assert(!categories.some(x=>x.category==='回收站测试'));
 const first=await call({action:'list',view:'items',category:'研发',format:'txt',sourceType:'folder'});
 const last=await call({action:'list',view:'items',category:'研发',format:'txt',sourceType:'folder',offset:20});
 assert.equal(first.total,25);assert.equal(first.items.length,20);assert.equal(last.items.length,5);
 assert(first.items.concat(last.items).every(x=>x.category==='研发'&&x.format==='txt'&&!x.registered));
 assert.equal(new Set(first.items.concat(last.items).map(x=>x.id)).size,25);
 const far=await call({action:'list',view:'items',category:'研发',format:'txt',sourceType:'folder',offset:1000});
 assert.equal(far.offset,20);assert.deepEqual(far.items,last.items);
 const keyword=await call({action:'list',view:'items',query:'raw-24',category:'研发',format:'txt',sourceType:'folder'});
 assert.equal(keyword.total,1);assert.equal(keyword.items[0].name,'raw-24.txt');
 const registered=await call({action:'list',view:'items',query:'会议别名',sourceType:'registered',format:'md'});
 assert.deepEqual(registered.items.map(x=>x.id),[managed.id]);
 const filtered=await call({action:'list',view:'categories',sourceType:'registered',format:'md'});
 assert.equal(filtered.total,2);assert.equal(filtered.category_total,2);assert(filtered.categories.every(x=>x.count===1&&x.registered===1&&x.folder===0));assert.deepEqual(filtered.items,[]);
 const empty=await call({action:'list',view:'items',category:'研发',query:'does-not-exist',offset:20});assert.equal(empty.offset,0);assert.equal(empty.total,0);assert.deepEqual(empty.items,[]);
 for(const bad of [{view:'invalid'},{view:'categories',category:'研发'},{view:'items',category:[]},{view:'items',sourceType:'invalid'},{view:'items',offset:-1},{view:'items',path:'/tmp'}])await call({action:'list',...bad},400);
 // Keep the existing list contract, full batch snapshot and direct files.
 const legacy=await call({action:'list'});assert.equal(legacy.page_size,50);assert.equal(legacy.items.length,42);
 const batch=await call({action:'batch-candidates'});assert.deepEqual(batch.items.map(x=>x.id).sort(),[managed.id,finance.id].sort());
 await call({action:'delete',library,id:managed.id,expectedVersion:1,confirm:true});
 const after=await call({action:'list',view:'categories',sourceType:'registered'});
 assert.deepEqual(after.categories.map(x=>x.category),['财务']);
 const restored=await call({action:'restore-deleted',library,id:managed.id,expectedVersion:1,confirm:true});
 const again=await call({action:'list',view:'items',category:'研发',sourceType:'registered'});
 assert.deepEqual(again.items.map(x=>x.id),[restored.id]);
 assert.equal(await readFile(join(config.templateDir,'研发','raw-24.txt'),'utf8'),'raw source');
});


test('P1 structural preview and field-label retrieval preserve the review contract',async t=>{
 const {call}=await fixture(t),{library}=await call({action:'list'});
 const bytes=Buffer.from('# 项目概况\n内容：{{topic}}\n').toString('base64');
 const report=await call({action:'analyze-upload',library,name:'report.md',data:bytes});
 assert.equal(report.review_schema,1);assert.equal(report.content_is_untrusted,true);
 assert.equal(report.structure[0].kind,'heading');assert.deepEqual(report.fields,['topic']);assert.deepEqual(report.suggestions,[]);
 const definitions=[{...report.fieldDefinitions[0],label:'项目目标',type:'long_text'}];
 const stored=await call({action:'publish',library,meta:{...meta,name:'report.md'},data:bytes,analysisSha:report.sha256,fieldDefinitions:definitions});
 assert.deepEqual(stored.fieldDefinitions,definitions);
 assert.deepEqual((await call({action:'list',query:'项目目标',view:'items'})).items.map(x=>x.id),[stored.id]);
 const existing=await call({action:'analyze-existing',library,id:stored.id,expectedVersion:1});
 assert.deepEqual(existing.fieldDefinitions,definitions);assert.equal(existing.sha256,report.sha256);
 const pdf=await call({action:'analyze-upload',library,name:'form.pdf',data:Buffer.from('%PDF-1.4').toString('base64')});
 assert.equal(pdf.status,'copy_only');assert.equal(pdf.suggestions.length,0);assert(pdf.warnings.some(x=>x.includes('只支持原样复制')));
});

test('M3 management persists and reads administrator-reviewed layout rules with version guards',async t=>{
 const {config,call}=await fixture(t);
 const initial=await call({action:'list'});
 const first=await publish(config.templateDir,{meta:{name:'layout.pdf',category:'reviewed'},bytes:Buffer.from('%PDF-policy-route')});
 const policy={schema:1,source_sha256:first.sha256,page_count:'same',
  anchors:[{id:'heading',text:'Agency heading',tolerance_pt:2,fixed:true}],
  relations:[],forbidden_text:[]};
 assert.match((await call({action:'layout-policy-save',library:initial.library,id:first.id,expectedVersion:1,policy},400)).error,/确认/);
 const saved=await call({action:'layout-policy-save',library:initial.library,id:first.id,expectedVersion:1,expectedRevision:0,policy,confirm:true});
 assert.deepEqual(saved.layoutPolicy,policy);assert.equal(saved.layoutPolicyRevision,1);
 const read=await call({action:'layout-policy-get',library:initial.library,id:first.id,expectedVersion:1});
 assert.deepEqual(read.policy,policy);assert.equal(read.revision,1);
 assert.match((await call({action:'layout-policy-get',library:initial.library,id:first.id,expectedVersion:2},400)).error,/冲突/);
 const changed=await publish(config.templateDir,{id:first.id,expectedVersion:1,
  meta:{name:'layout.pdf',category:'reviewed'},bytes:Buffer.from('%PDF-policy-route-v2')});
 assert.equal((await registeredLoad(config.templateDir,first.id)).item.layoutPolicy,undefined);
 assert.match((await call({action:'layout-policy-get',library:initial.library,id:first.id,expectedVersion:1},400)).error,/冲突/);
 assert.equal(changed.version,2);
});

test('M4 owner management endpoints analyze, save and read approved template families',async t=>{
 const {config,call}=await fixture(t),initial=await call({action:'list'}),library=initial.library;
 const first=await publish(config.templateDir,{meta:{name:'office-a.md',category:'行政'},bytes:Buffer.from('# 一、项目概况\n\n项目背景\n')});
 const second=await publish(config.templateDir,{meta:{name:'office-b.md',category:'研发'},bytes:Buffer.from('# 二、项目概况\n\n项目背景\n')});
 const members=[first,second].map(x=>({id:x.id,version:x.version,sha256:x.sha256}));
 const analysis=await call({action:'family-analyze',library,members,preset:'gongwen'});
 const candidate=analysis.candidates.find(x=>x.kind==='section'&&x.label==='项目概况');
 assert(candidate);
 const saved=await call({action:'family-save',library,name:'公文参考族',description:'测试',preset:'gongwen',members,analysisId:analysis.analysisId,
  sections:[{candidateKey:candidate.candidateKey,required:true}],exceptions:[],expectedRevision:0,confirm:true});
 assert.equal(saved.revision,1);
 const list=await call({action:'family-list',library});assert.equal(list.families.length,1);assert.equal(list.families[0].stale,false);
 const detail=await call({action:'family-get',library,id:saved.id});assert.equal(detail.sections[0].required,true);
 assert.match((await call({action:'family-save',library,id:saved.id,name:saved.name,description:'测试',preset:'gongwen',members,analysisId:analysis.analysisId,
  sections:[{candidateKey:candidate.candidateKey,required:false}],exceptions:[],expectedRevision:0,confirm:true},400)).error,/其他管理员修改/);
 await call({action:'family-list',library:'stale'},400);
});
