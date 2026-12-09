import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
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


test('analysis preview pins bytes, validates definitions, blocks incompatible replacement and preserves history',async t=>{
 const {config,call}=await fixture(t);const {library}=await call({action:'list'});
 const first=await call({action:'analyze-upload',library,name:'meeting.md',data});
 assert.equal(first.content_is_untrusted,true);assert.deepEqual(first.fields,['topic']);
 const defs=[{key:'topic',label:'Meeting date',type:'date',required:true,instructions:'ISO date'}];
 assert.match((await call({action:'publish',library,meta,data,fieldDefinitions:defs,analysisSha:'wrong'},400)).error,/不一致/);
 const v=await call({action:'publish',library,meta,data,fieldDefinitions:defs,analysisSha:first.sha256});
 assert.equal(v.fieldDefinitions[0].type,'date');
 const {detail,generate}=await import('../src/core.js');
 const d=await detail(config,v.id);assert.deepEqual(d.fields,['topic']);
 await assert.rejects(generate(config,{id:v.id,sha256:d.sha256,version:v.version,values:{topic:'2026-02-30'}}),/日期/);
 const out=await generate(config,{id:v.id,sha256:d.sha256,version:v.version,values:{topic:'2026-12-09'}});
 assert.equal(await readFile(out.path,'utf8'),'2026-12-09');
 const nextData=Buffer.from('{{title}}').toString('base64');
 assert.match((await call({action:'publish',library,id:v.id,expectedVersion:1,meta,data:nextData},400)).error,/占位符/);
 const next=await call({action:'analyze-upload',library,name:'meeting.md',data:nextData});
 const payload={action:'publish',library,id:v.id,expectedVersion:1,meta,data:nextData,fieldDefinitions:next.fieldDefinitions,analysisSha:next.sha256};
 assert.match((await call(payload,400)).error,/确认/);
 const v2=await call({...payload,confirmFieldChange:true});assert.equal(v2.version,2);
 const restored=await call({action:'rollback',library,id:v.id,expectedVersion:2,targetVersion:1});
 assert.equal(restored.fieldDefinitions[0].type,'date');
});
