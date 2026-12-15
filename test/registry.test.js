import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {publish,history,rollback,registeredLoad,deleteTemplate,restoreTemplate,deletedTemplates,saveLayoutPolicy,getLayoutPolicy} from '../src/registry.js';import {scan,search,detail,generate} from '../src/core.js';import {startAdmin} from '../admin.js';
async function fixture(t){const base=await mkdtemp(join(tmpdir(),'reg-'));t.after(()=>rm(base,{recursive:true,force:true}));const templateDir=join(base,'templates'),outputDir=join(base,'out');await mkdir(templateDir);return {templateDir,outputDir};}
const meta={name:'会议.md',category:'行政',aliases:['纪要'],description:'会议讨论'};
const publishOne=(dir,opts={})=>publish(dir,{meta,bytes:Buffer.from('{{topic}}'),...opts});
test('managed metadata, versions, search, render, rollback',async t=>{const c=await fixture(t);await writeFile(join(c.templateDir,'legacy.txt'),'legacy');const v=await publishOne(c.templateDir);assert.equal(v.version,1);assert.equal(search(await scan(c.templateDir),'纪要')[0].id,v.id);assert.equal((await scan(c.templateDir)).length,2);const d=await detail(c,v.id);assert.deepEqual(d.fields,['topic']);const g=await generate(c,{id:v.id,sha256:d.sha256,version:d.version,values:{topic:'发布'}});assert.equal(await readFile(g.path,'utf8'),'发布');assert.equal(g.template_version,1);const next=await publishOne(c.templateDir,{id:v.id,expectedVersion:1,bytes:Buffer.from('v2')});assert.equal(next.version,2);await assert.rejects(generate(c,{id:v.id,sha256:d.sha256,version:d.version}),/版本/);await assert.rejects(publishOne(c.templateDir,{id:v.id,expectedVersion:1}),/冲突/);const back=await rollback(c.templateDir,{id:v.id,targetVersion:1,expectedVersion:2});assert.equal(back.version,3);assert.equal(back.sha256,v.sha256);assert.equal((await history(c.templateDir,v.id)).length,3);await assert.rejects(generate(c,{id:v.id,sha256:v.sha256,version:1}),/版本/);assert.equal((await registeredLoad(c.templateDir,v.id)).bytes.toString(),'{{topic}}');});
test('reject invalid names and format changes',async t=>{const c=await fixture(t);for(const name of ['../x.md','a\\x.md','CON.txt','x.exe','.a.md'])await assert.rejects(publishOne(c.templateDir,{meta:{...meta,name}}));const v=await publishOne(c.templateDir);await assert.rejects(publishOne(c.templateDir,{id:v.id,expectedVersion:1,meta:{...meta,name:'other.txt'}}),/格式/);});
test('detect tampered object',async t=>{const c=await fixture(t);const v=await publishOne(c.templateDir);await writeFile(join(c.templateDir,'.template-center','objects',v.sha256),'xxxxxxxxx');await assert.rejects(registeredLoad(c.templateDir,v.id),/异常|校验/);});
test('loopback admin authentication and publish flow',async t=>{const c=await fixture(t);const a=await startAdmin(c.templateDir);t.after(()=>new Promise(resolve=>a.server.close(resolve)));assert.equal((await fetch(a.origin+'/')).status,200);assert.equal((await fetch(a.origin+'/api/templates')).status,401);const headers={Authorization:'Bearer '+a.token,'Content-Type':'application/json'};assert.equal((await fetch(a.origin+'/api/templates',{headers:{...headers,Origin:'https://invalid.example'}})).status,403);const r=await fetch(a.origin+'/api/publish',{method:'POST',headers,body:JSON.stringify({meta,data:Buffer.from('{{topic}}').toString('base64')})});assert.equal(r.status,200);const v=await r.json();const list=await (await fetch(a.origin+'/api/templates',{headers})).json();assert.equal(list[0].id,v.id);assert.equal(await (await fetch(a.origin+'/api/file?id='+v.id,{headers})).text(),'{{topic}}');assert.equal((await (await fetch(a.origin+'/api/history?id='+v.id,{headers})).json()).length,1);});
test('reject null Office fields without starting subprocess',async()=>{const {office}=await import('../src/office.js');await assert.rejects(office({pythonPath:'never-start'},'docx',Buffer.from('x'),null),/字段/);});

test('logical deletion excludes generation and preserves shared object bytes and history',async t=>{
 const c=await fixture(t),a=await publishOne(c.templateDir),b=await publishOne(c.templateDir,{meta:{...meta,name:'copy.md'}});
 const detailBefore=await detail(c,a.id);
 await deleteTemplate(c.templateDir,{id:a.id,expectedVersion:1,confirm:true});
 assert.equal(search(await scan(c.templateDir),'').some(x=>x.id===a.id),false);
 await assert.rejects(generate(c,{id:a.id,sha256:a.sha256,version:1}),/已删除/);
 await assert.rejects(detail(c,a.id),/已删除/);
 assert.equal((await registeredLoad(c.templateDir,b.id)).bytes.toString(),'{{topic}}');
 assert.equal((await deletedTemplates(c.templateDir))[0].historyCount,1);
 const disk=JSON.parse(await readFile(join(c.templateDir,'.template-center','registry.json'),'utf8'));assert(!disk.records.some(x=>x.id===a.id));assert.equal(disk.trash[0].id,a.id);
 const restored=await restoreTemplate(c.templateDir,{id:a.id,expectedVersion:1,confirm:true});
 assert.notEqual(restored.id,a.id);assert.equal(restored.sha256,detailBefore.sha256);
 assert.equal((await history(c.templateDir,restored.id)).length,1);
});
test('loopback deletion and restoration require authenticated owner token',async t=>{
 const c=await fixture(t),v=await publishOne(c.templateDir),a=await startAdmin(c.templateDir);
 t.after(()=>new Promise(resolve=>a.server.close(resolve)));
 const body=JSON.stringify({id:v.id,expectedVersion:1,confirm:true});
 const send=(path,auth)=>fetch(a.origin+path,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+a.token}:{})},body});
 assert.equal((await send('/api/delete',false)).status,401);
 assert.equal((await send('/api/delete',true)).status,200);
 assert.equal((await send('/api/restore-deleted',false)).status,401);
 const restored=await (await send('/api/restore-deleted',true)).json();assert.notEqual(restored.id,v.id);assert.equal(restored.version,1);
});

test('M3 reviewed layout policy is version-bound, revision-guarded and preserved only for identical bytes',async t=>{
 const c=await fixture(t),bytes=Buffer.from('%PDF-layout-policy-v1');
 const first=await publish(c.templateDir,{meta:{name:'policy.pdf',category:'行政'},bytes});
 const policy={schema:1,source_sha256:first.sha256,page_count:'same',
  anchors:[{id:'title',text:'Agency',tolerance_pt:2,fixed:true}],
  relations:[],forbidden_text:['Old title']};
 const saved=await saveLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:1,expectedRevision:0,policy});
 assert.deepEqual(saved.layoutPolicy,policy);
 assert.equal(saved.layoutPolicyRevision,1);
 assert.ok(saved.layoutPolicySavedAt);
 await assert.rejects(saveLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:1,expectedRevision:0,
  policy:{...policy,forbidden_text:['Stale overwrite']} }),/其他管理员修改/);
 const revisedPolicy={...policy,forbidden_text:['Updated old title']};
 const revised=await saveLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:1,expectedRevision:1,policy:revisedPolicy});
 assert.equal(revised.layoutPolicyRevision,2);
 assert.deepEqual((await getLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:1})).policy,revisedPolicy);
 await assert.rejects(saveLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:2,expectedRevision:2,policy}),/冲突/);
 await assert.rejects(saveLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:1,expectedRevision:2,
  policy:{...revisedPolicy,source_sha256:'b'.repeat(64)}}),/Invalid reviewed policy/);
 await assert.rejects(getLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:2}),/冲突/);
 const row=(await (await import('../src/registry.js')).registered(c.templateDir)).find(x=>x.id===first.id);
 assert.equal(row.layoutPolicyConfigured,true);assert.equal(row.layoutPolicyRevision,2);
 assert.equal(Object.hasOwn(row,'layoutPolicy'),false);
 const metadataOnly=await publish(c.templateDir,{id:first.id,expectedVersion:1,
  meta:{name:'policy.pdf',category:'updated'},bytes});
 assert.equal(metadataOnly.version,2);assert.deepEqual(metadataOnly.layoutPolicy,revisedPolicy);
 assert.equal(metadataOnly.layoutPolicyRevision,2);
 const changed=await publish(c.templateDir,{id:first.id,expectedVersion:2,
  meta:{name:'policy.pdf',category:'updated'},bytes:Buffer.from('%PDF-layout-policy-v2')});
 assert.equal(changed.version,3);assert.equal(changed.layoutPolicy,undefined);
 const restored=await rollback(c.templateDir,{id:first.id,targetVersion:2,expectedVersion:3});
 assert.equal(restored.version,4);assert.deepEqual(restored.layoutPolicy,revisedPolicy);
 assert.equal((await getLayoutPolicy(c.templateDir,{id:first.id,expectedVersion:4})).revision,2);
});
