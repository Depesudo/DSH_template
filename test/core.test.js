import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir,writeFile,readFile,rm,symlink,realpath} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {roots,scan,search,load,fields,render,generate} from '../src/core.js';import {getDefaultPaths} from '../src/paths.js';
async function fixture(t){const base=await mkdtemp(join(tmpdir(),'template-'));t.after(()=>rm(base,{recursive:true,force:true}));const templateDir=join(base,'templates'),outputDir=join(base,'out');await mkdir(templateDir);await writeFile(join(templateDir,'会议.md'),'主题 {{topic}}');return {templateDir,outputDir};}
test('roots creates both missing directories and uses defaults for blank legacy configuration',async t=>{const base=await mkdtemp(join(tmpdir(),'template-defaults-'));t.after(()=>rm(base,{recursive:true,force:true}));const defaults=getDefaultPaths(join(base,'data'));const r=await roots({templateDir:'',outputDir:''},defaults);assert.equal(r.source,await realpath(defaults.templateDir));assert.equal(r.output,await realpath(defaults.outputDir));assert.equal((await scan(r.source)).length,0);});
test('roots creates missing explicitly configured template and output directories',async t=>{const base=await mkdtemp(join(tmpdir(),'template-create-'));t.after(()=>rm(base,{recursive:true,force:true}));const templateDir=join(base,'missing-templates'),outputDir=join(base,'missing-output');const r=await roots({templateDir,outputDir});assert.equal(r.source,await realpath(templateDir));assert.equal(r.output,await realpath(outputDir));});
test('search and generate without overwrite',async t=>{const c=await fixture(t);const {source}=await roots(c);const [item]=search(await scan(source),'会议');const d=await load(source,item.id);const a=await generate(c,{id:item.id,sha256:d.sha256,values:{topic:'测试'}});assert.equal(await readFile(a.path,'utf8'),'主题 测试');assert.equal(await readFile(join(source,'会议.md'),'utf8'),'主题 {{topic}}');const b=await generate(c,{id:item.id,sha256:d.sha256});assert.notEqual(a.path,b.path);});
test('reject stale hash and unknown id',async t=>{const c=await fixture(t);const {source}=await roots(c);const [item]=await scan(source);await assert.rejects(generate(c,{id:item.id,sha256:'old'}),/版本/);await assert.rejects(load(source,'../secret'));});
test('fields strict and literal',()=>{assert.deepEqual(fields('{{a}} {{a}}'),['a']);assert.equal(render('{{a}}',{a:'$&'}),'$&');assert.throws(()=>render('{{a}}',{}));assert.throws(()=>render('{{a}}',{a:'x',b:'y'}));});
test('reject overlapping paths',async t=>{const c=await fixture(t);await assert.rejects(roots({...c,outputDir:c.templateDir}),/重叠/);});
test('ignore symbolic links',async t=>{const c=await fixture(t);try{await symlink(join(c.templateDir,'会议.md'),join(c.templateDir,'link.md'));}catch(e){if(e.code==='EPERM'){t.skip('symlink privilege');return;}throw e;}assert.equal((await scan(c.templateDir)).length,1);});
test('binary copy preserves bytes and rejects fill without configured Python',async t=>{const c={...await fixture(t)};c.pythonPath=join(c.templateDir,'missing-python');const bytes=Buffer.from([0,1,255]);await writeFile(join(c.templateDir,'sample.docx'),bytes);const item=(await scan(c.templateDir)).find(x=>x.format==='docx');const d=await load(c.templateDir,item.id);const a=await generate(c,{id:item.id,sha256:d.sha256});assert.deepEqual(await readFile(a.path),bytes);await assert.rejects(generate(c,{id:item.id,sha256:d.sha256,values:{}}),/Python 3/);});
test('reject excessive text expansion',()=>{assert.throws(()=>render('{{a}}'.repeat(400),{a:'a'.repeat(100000)}),/过大/);});

test('canonicalize caller root before direct load',async t=>{const c=await fixture(t);const [item]=await scan(c.templateDir);const aliased=await realpath(c.templateDir);assert.equal((await load(aliased,item.id)).bytes.toString(),'主题 {{topic}}');if(process.platform==='win32'){const variant=aliased[0].toLowerCase()+aliased.slice(1);assert.equal((await load(variant,item.id)).sha256,(await load(aliased,item.id)).sha256);}});


test('P1 local intent search ranks exact matches first and explains fallback',()=>{
 const entry=(id,name,category='研发',extra={})=>({id,name,category,format:name.split('.').at(-1),relativePath:category+'/'+name,...extra});
 const items=[entry('a','项目立项书.docx'),entry('b','项目申报.xlsx'),entry('c','会议纪要.docx','办公'),entry('d','自定义报告.md','其他',{aliases:['特殊研发汇报'],fieldDefinitions:[{label:'检测机构'}]}),entry('e','项目申请.docx')];
 const ranked=search(items,'项目申请',undefined,{withEvidence:true});
 assert.equal(ranked[0].id,'e');assert.equal(ranked[0].searchMatch.method,'keyword');
 assert(ranked.slice(1).every(t=>t.searchMatch.requiresConfirmation));
 assert.deepEqual(search(items,'请帮我撰写项目立项申请Word文档','docx').map(t=>t.id),['a','e']);
 assert.deepEqual(search(items,'生成一份会议记录','docx').map(t=>t.id),['c']);
 assert.deepEqual(search(items,'请使用特殊研发汇报生成文件').map(t=>t.id),['d']);
 assert.deepEqual(search(items,'检测机构').map(t=>t.id),['d']);
 assert.deepEqual(search(items,'项目立项书.docx').map(t=>t.id),['a']);
 assert.deepEqual(search(items,'不存在的文件.docx'),[]);
 assert.deepEqual(search(items,'完全无关的自然语言'),[]);
 assert.deepEqual(search(items,'项目申报','pdf'),[]);
 assert.deepEqual(search(items,'项目立项书．ｄｏｃｘ').map(t=>t.id),['a']);
 assert.equal(search(items,'').length,items.length);
 assert.throws(()=>search(items,'a'.repeat(501)),/500/);
});
