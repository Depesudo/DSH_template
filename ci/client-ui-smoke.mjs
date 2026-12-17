// Real Chromium + React interaction smoke, with a fixture slot owner and
// HTTP bridge. The independent upstream-harness matrix exercises the actual
// authenticated Connection dispatcher. This is not an Electron product test.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {generate} from '../src/core.js';
import {publish as publishRegistry} from '../src/registry.js';
import {createManagementHandler,MANAGEMENT_PATH} from '../src/manage.js';

const deps=resolve(process.argv[2]);
const req=createRequire(join(deps,'package.json'));
const esbuild=req('esbuild'),{chromium}=req('playwright');
const dir=await mkdtemp(join(tmpdir(),'template-ui-'));
let browser,server;
try{
  const config={templateDir:join(dir,'templates'),outputDir:join(dir,'output'),pythonPath:'',pdfTextPath:process.env.M2_PDFTEXT??'',pdfFontsPath:process.env.M2_PDFFONTS??'',sofficePath:process.env.M3_SOFFICE??'',pdfCairoPath:process.env.M3_PDFCAIRO??''};
  const handler=createManagementHandler(config);
  const client=await readFile(new URL('../client.js',import.meta.url),'utf8');
  const fixture=[
    "import * as React from 'react';",
    "import {createRoot} from 'react-dom/client';",
    "const root=createRoot(document.getElementById('root'));",
    "let snapshot={status:'ready',writable:true,revision:1,value:"+JSON.stringify(config)+"};",
    "const listeners=new Set();",
    "const form={getSnapshot:()=>snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},async mutate(ops,revision){if(revision!==snapshot.revision)return false;const value={...snapshot.value};for(const op of ops)value[op.path[0]]=op.value;snapshot={...snapshot,revision:revision+1,value};for(const fn of listeners)fn();return true;}};",
    "window.__templateCarrierCalls=0;",
    "if(new URL(location.href).searchParams.has('carrier'))window.__DSH_TRANSPORT__={fetch(path,init){window.__templateCarrierCalls++;return fetch(path,init);}};",
    "window.__ModuleLoader__={load(def){const plugin=def.factory(name=>{if(name!=='react')throw Error('Unexpected module '+name);return React;});plugin.apply({configForms:{get(id){if(id!=='template-center')throw Error('Wrong namespace');return form;}},locale:{register(){return()=>{};}},effect(fn){return fn();},slots:{inject(name,fn){if(name!=='plugins.bundle.config')throw Error('Wrong slot');return fn();},register(entry,Page){if(entry.key!=='dsh-template-center')throw Error('Wrong package key');root.render(React.createElement(Page,{view:'page'}));return()=>root.unmount();}}});}};",
    client
  ].join('\n');
  const built=await esbuild.build({stdin:{contents:fixture,resolveDir:deps,sourcefile:'template-fixture.js',loader:'js'},bundle:true,platform:'browser',format:'iife',write:false,define:{'process.env.NODE_ENV':'"production"'}});
  const js=built.outputFiles[0].contents;
  server=createServer(async(incoming,outgoing)=>{
    try{
      const url=new URL(incoming.url,'http://127.0.0.1');
      if(url.pathname==='/'){
        outgoing.writeHead(200,{'content-type':'text/html; charset=utf-8'});
        outgoing.end('<!doctype html><meta charset="utf-8"><title>Template manager fixture</title><div id="root"></div><script src="fixture.js"></script>');
      }else if(url.pathname==='/fixture.js'){
        outgoing.writeHead(200,{'content-type':'application/javascript'});outgoing.end(js);
      }else if(url.pathname===MANAGEMENT_PATH&&incoming.method==='POST'){
        const response=await handler(new Request('http://127.0.0.1'+incoming.url,{method:'POST',headers:incoming.headers,body:Readable.toWeb(incoming),duplex:'half'}));
        outgoing.writeHead(response.status,Object.fromEntries(response.headers));outgoing.end(Buffer.from(await response.arrayBuffer()));
      }else{outgoing.writeHead(404);outgoing.end();}
    }catch(error){outgoing.writeHead(500);outgoing.end(String(error));}
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({acceptDownloads:true});
  const errors=[];page.on('pageerror',error=>errors.push(String(error)));
  page.on('dialog',dialog=>dialog.accept());
  const button=name=>page.getByRole('button',{name,exact:true});
  const status=message=>page.getByText(message,{exact:true}).waitFor({timeout:20000});
  await page.goto(origin);
  await status('已加载 0 个模板');
  await page.locator('input[type=file]').last().setInputFiles({name:'meeting.md',mimeType:'text/markdown',buffer:Buffer.from('{{topic}}')});
  await page.getByLabel('分类',{exact:true}).fill('办公');
  await page.getByLabel('别名（逗号分隔）',{exact:true}).fill('会议纪要');
  await page.getByLabel('用途说明',{exact:true}).fill('初版会议模板');
  await button('解析模板').click();
  await status('解析完成，请核对字段定义和候选区域');
  await page.getByLabel('字段名称 1',{exact:true}).fill('会议主题');
  await button('发布模板').click();
  await status('已发布 meeting.md · 版本 1');
  // Metadata-only update should not require a new file.
  await page.getByLabel('分类',{exact:true}).fill('研发');
  await button('发布新版本').click();
  await status('已发布 meeting.md · 版本 2');
  // Actual browser download and exact-byte check.
  const downloadPromise=page.waitForEvent('download');
  await button('下载 meeting.md').click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),'meeting.md');
  assert.equal(await readFile(await download.path(),'utf8'),'{{topic}}');
  await status('已请求下载 meeting.md');
  // File replacement creates another version, then restore the first one.
  await page.locator('input[type=file]').last().setInputFiles({name:'meeting.md',mimeType:'text/markdown',buffer:Buffer.from('v3 {{topic}}')});
  await button('解析模板').click();
  await status('解析完成，请核对字段定义和候选区域');
  assert.equal(await page.getByLabel('字段名称 1',{exact:true}).inputValue(),'会议主题');
  await button('发布新版本').click();
  await status('已发布 meeting.md · 版本 3');
  await button('恢复版本 1').click();
  await status('已回退并生成版本 4');
  const restoredPromise=page.waitForEvent('download');
  await button('下载 meeting.md').click();
  assert.equal(await readFile(await (await restoredPromise).path(),'utf8'),'{{topic}}');
  await status('已请求下载 meeting.md');
  await page.getByRole('textbox',{name:'搜索模板'}).fill('会议纪要');
  await button('搜索').click();
  await status('已加载 1 个模板');
  await page.getByLabel('格式筛选').selectOption('pdf');
  await button('搜索').click();
  await status('已加载 0 个模板');
  await page.getByLabel('格式筛选').selectOption('');
  await button('搜索').click();
  await status('已加载 1 个模板');
  await button('健康检查').click();
  await status('健康检查已完成');
  await page.locator('[data-template-health]').getByText('核心：就绪',{exact:false}).waitFor();
  await button('运行配置').click();
  assert.equal(await page.getByLabel('模板目录',{exact:true}).inputValue(),config.templateDir);
  await button('模板管理').click();
  await status('已加载 1 个模板');
  assert.deepEqual(errors,[]);
  // Exercise the same relative route through the shell-provided fetch hook.
  const carrier=await browser.newPage();
  await carrier.goto(origin+'/?carrier=1');
  await carrier.getByText('已加载 1 个模板',{exact:true}).waitFor({timeout:20000});
  assert(await carrier.evaluate(()=>window.__templateCarrierCalls)>0);

  // Batch uses the complete registered snapshot independently of list filtering.
  const before=await handler(new Request('http://fixture'+MANAGEMENT_PATH,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'batch-candidates'})}));
  const snap=await before.json();
  const initialMeeting=snap.items.find(x=>x.name==='meeting.md');
  const publish=async payload=>{
    const response=await handler(new Request('http://fixture'+MANAGEMENT_PATH,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}));
    assert.equal(response.status,200);return response.json();
  };
  const report=await publish({action:'publish',library:snap.library,meta:{name:'report.txt',category:'研发',aliases:['report'],description:'报告'},data:Buffer.from('old report').toString('base64')});
  await button('批量操作').click();
  await button('批量替换').click();
  const batch=page.locator('[data-template-batch]');
  const batchFiles=batch.locator('input[type=file]');
  const selection=[
    {name:'meeting.md',mimeType:'text/markdown',buffer:Buffer.from('batch meeting {{topic}}')},
    {name:'report.txt',mimeType:'text/plain',buffer:Buffer.from('batch report')},
    {name:'unmatched.pdf',mimeType:'application/pdf',buffer:Buffer.from('unmatched')},
  ];
  await batchFiles.setInputFiles(selection);
  await status('匹配完成，请核对每个目标及当前版本。');
  assert.equal(await batch.getByLabel('目标模板 meeting.md 1').inputValue(),initialMeeting.id);
  assert.equal(await batch.getByLabel('目标模板 report.txt 2').inputValue(),report.id);
  assert.equal(await batch.getByLabel('目标模板 unmatched.pdf 3').inputValue(),'');
  await batch.getByLabel('统一更新说明').fill('年度更新');
  await button('确认批量发布').click();
  await status('批量完成：成功 2，失败 0，未确认 0，未执行 1');
  assert.equal((await publish({action:'history',library:snap.library,id:initialMeeting.id}))[0].version,initialMeeting.version+1);
  const reportHistory=await publish({action:'history',library:snap.library,id:report.id});
  assert.equal(reportHistory[0].version,2);assert.equal(reportHistory[0].category,'研发');assert.equal(reportHistory[0].note,'年度更新');
  const reportData=await publish({action:'download',library:snap.library,id:report.id,expectedVersion:2});
  assert.equal(Buffer.from(reportData.data,'base64').toString(),'batch report');
  // Duplicate target must never be published, even with two same-format filenames.
  await button('清空 / 重新选择').click();
  await batchFiles.setInputFiles([selection[0],{name:'different.md',mimeType:'text/markdown',buffer:Buffer.from('duplicate')}]);
  await status('匹配完成，请核对每个目标及当前版本。');
  await batch.getByLabel('目标模板 different.md 2').selectOption(initialMeeting.id);
  assert(await button('确认批量发布').isDisabled());
  // Add is a separate workflow. Duplicate existing names and invalid Office files are not silently registered.
  await button('批量新增').click();
  const add=page.locator('[data-template-batch-add]');
  await add.getByLabel('默认分类',{exact:true}).fill(initialMeeting.category);
  await add.locator('input[type=file]').setInputFiles([
    {name:'proposal.md',mimeType:'text/markdown',buffer:Buffer.from('Project: {{project}}')},
    {name:'meeting.md',mimeType:'text/markdown',buffer:Buffer.from('{{topic}}')},
    {name:'guide.txt',mimeType:'text/plain',buffer:Buffer.from('Instructions')},
    {name:'invalid.docx',mimeType:'application/octet-stream',buffer:Buffer.from('not OOXML')}
  ]);
  await status('解析结束：成功 3，失败 1，未解析 0。请审核后发布。');
  assert(await add.getByLabel('选择新增 1').isChecked());
  assert(!(await add.getByLabel('选择新增 2').isChecked()));
  assert(await add.getByLabel('选择新增 3').isChecked());
  assert(await add.getByLabel('选择新增 4').isDisabled());
  assert(await button('确认批量新增').isDisabled());
  await add.getByLabel('选择新增 2').check();
  assert(await button('确认批量新增').isDisabled());
  await add.getByLabel('选择新增 2').uncheck();
  await add.locator('article').nth(0).getByText('编辑名称、分类与字段',{exact:true}).click();
  await add.getByLabel('新增别名 1').fill('立项申请');
  await add.getByLabel('字段名称 1',{exact:true}).fill('项目名称');
  await add.getByLabel('统一登记说明').fill('首次登记');
  await add.getByLabel('确认所选模板字段').check();
  await button('确认批量新增').click();
  await status('新增完成：成功 2，失败 0，未确认 0，未执行 2');
  const added=await publish({action:'batch-candidates'});
  const proposal=added.items.find(x=>x.name==='proposal.md');
  assert.equal(proposal.version,1);assert.equal(proposal.category,initialMeeting.category);assert.deepEqual(proposal.aliases,['立项申请']);assert.equal(proposal.fieldDefinitions[0].label,'项目名称');
  assert.equal(added.items.filter(x=>x.name==='meeting.md').length,1);
  assert.equal(added.items.find(x=>x.name==='guide.txt').version,1);
  assert.equal(added.items.some(x=>x.name==='invalid.docx'),false);
  await button('模板管理').click();
  await page.getByRole('button',{name:'打开分类 '+proposal.category,exact:true}).click();
  await page.getByRole('button',{name:'删除模板 proposal.md',exact:true}).waitFor();
  // Main page normally auto-accepts dialogs. Use a dedicated page to test cancel.
  const deletionPage=await browser.newPage();
  await deletionPage.goto(origin);
  await deletionPage.getByRole('button',{name:'打开分类 '+proposal.category,exact:true}).click();
  const del=deletionPage.getByRole('button',{name:'删除模板 proposal.md',exact:true});
  await del.waitFor();deletionPage.once('dialog',d=>d.dismiss());await del.click();
  assert((await publish({action:'batch-candidates'})).items.some(x=>x.id===proposal.id));
  deletionPage.once('dialog',d=>d.accept());await del.click();
  await deletionPage.getByText('已移入回收站 proposal.md',{exact:true}).waitFor();
  assert(!(await publish({action:'batch-candidates'})).items.some(x=>x.id===proposal.id));
  await deletionPage.getByRole('button',{name:'模板回收站',exact:true}).click();
  const restore=deletionPage.getByRole('button',{name:'恢复模板 proposal.md',exact:true});
  await restore.waitFor();deletionPage.once('dialog',d=>d.accept());await restore.click();
  await deletionPage.getByText('已恢复 proposal.md',{exact:true}).waitFor();
  const revived=(await publish({action:'batch-candidates'})).items.find(x=>x.name==='proposal.md');
  assert(revived&&revived.id!==proposal.id&&revived.version===proposal.version);
  await deletionPage.close();
  console.log('REAL CHROMIUM TEMPLATE DELETE: cancel, logical delete, recycle bin restore and stale ID isolation passed.');
  // Browsing defaults to category summaries, not an expanded template list.
  const rawCategory='研发批量浏览';
  const rawDir=join(config.templateDir,rawCategory);await mkdir(rawDir);
  for(let i=0;i<25;i++)await writeFile(join(rawDir,'sample-'+String(i).padStart(2,'0')+'.txt'),'raw fixture');
  const browsePage=await browser.newPage();
  const browseButton=name=>browsePage.getByRole('button',{name,exact:true});
  const browseResults=browsePage.locator('[data-template-results]');
  const browseCategories=browsePage.locator('[data-template-categories]');
  const browsePagination=browsePage.locator('[data-template-pagination]');
  await browsePage.goto(origin);
  const rawCard=browseButton('打开分类 '+rawCategory);
  await rawCard.waitFor();
  assert.match(await rawCard.textContent(),/25 个模板/);
  assert.match(await rawCard.textContent(),/注册 0 · 直读 25/);
  assert.equal(await browseResults.count(),0);
  assert.equal(await browsePage.getByRole('button',{name:'下载 sample-00.txt',exact:true}).count(),0);
  await browsePage.getByLabel('格式筛选').selectOption('txt');
  await browsePage.getByLabel('来源筛选').selectOption('folder');
  await browseButton('搜索').click();
  await browsePage.locator('[data-template-applied-filters]').getByText('已应用：TXT · 文件夹直读',{exact:true}).waitFor();
  assert.equal(await browseCategories.getByRole('button').count(),1);
  await rawCard.click();
  await browsePagination.getByText('1–20 / 25 个模板',{exact:true}).waitFor();
  assert.equal(await browseResults.locator('article').count(),20);
  assert.equal(await browseResults.getByRole('button',{name:/删除模板/}).count(),0);
  await browseButton('下一页').click();
  await browsePagination.getByText('21–25 / 25 个模板',{exact:true}).waitFor();
  assert.equal(await browseResults.locator('article').count(),5);
  await browsePage.getByRole('textbox',{name:'搜索模板'}).fill('sample-24');
  await browseButton('搜索').click();
  await browsePagination.getByText('1–1 / 1 个模板',{exact:true}).waitFor();
  assert.equal(await browseResults.locator('article').count(),1);
  await browseButton('返回分类').click();await rawCard.waitFor();
  assert.match(await rawCard.textContent(),/1 个模板/);
  assert.equal(await browseResults.count(),0);
  await browseButton('清除筛选').click();
  await browsePage.getByRole('textbox',{name:'搜索模板'}).fill('立项申请');
  await browseButton('搜索').click();
  await browsePage.getByRole('button',{name:'编辑 proposal.md',exact:true}).waitFor();
  assert.equal(await browseResults.locator('article').count(),1);
  await browsePage.getByLabel('来源筛选').selectOption('folder');
  await browseButton('搜索').click();
  await browseResults.getByText('当前条件下没有匹配模板，可返回分类或清除筛选。',{exact:true}).waitFor();
  await browseButton('清除筛选').click();
  await rawCard.waitFor();
  assert.equal(await browseResults.count(),0);
  await browseButton('查看全部模板').click();
  await browseResults.waitFor();
  assert.equal(await browseResults.locator('article').count(),20);
  await browseButton('返回分类').click();await rawCard.waitFor();
  for(let i=0;i<13;i++){const d=join(config.templateDir,'分页分类-'+i);await mkdir(d);await writeFile(join(d,'example.md'),'raw');}
  await browseButton('刷新模板库').click();
  await browsePagination.getByText(/^1–12 \/ \d+ 个分类$/).waitFor();
  assert.equal(await browseCategories.getByRole('button').count(),12);
  await browseButton('下一页').click();
  await browsePagination.getByText(/^13–\d+ \/ \d+ 个分类$/).waitFor();
  assert.equal(await browseResults.count(),0);
  await browsePage.setViewportSize({width:520,height:900});
  assert(await browsePage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await browsePage.close();
  console.log('REAL CHROMIUM CATEGORY BROWSE: collapsed default, whole-library counts, exact category, combined filters, cross-page search, item/category pagination and explicit all-results passed.');
  // P1 interactive review: actual Python ZIP parser and the real UI.
  const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>项目概况</w:t></w:r></w:p><w:p><w:r><w:t>项目名称：____</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>预算</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc><w:tc><w:p><w:r><w:t>日期</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl></w:body></w:document>';
  const fixtureDocx=execFileSync('python3',['-I','-B','-c','import io,zipfile,sys\nbuf=io.BytesIO()\nwith zipfile.ZipFile(buf,"w",zipfile.ZIP_DEFLATED) as z:\n z.writestr("[Content_Types].xml","<Types/>")\n z.writestr("word/document.xml",sys.argv[1])\nsys.stdout.buffer.write(buf.getvalue())',xml]);
  const reviewPage=await browser.newPage();
  reviewPage.on('dialog',d=>d.accept());reviewPage.on('pageerror',e=>errors.push(String(e)));
  const reviewButton=name=>reviewPage.getByRole('button',{name,exact:true});
  await reviewPage.goto(origin);
  await reviewPage.locator('[data-template-categories]').waitFor();
  await reviewPage.locator('input[type=file]').last().setInputFiles({name:'p1-project.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fixtureDocx});
  await reviewPage.getByLabel('分类',{exact:true}).fill('P1审核');
  await reviewButton('解析模板').click();
  await reviewPage.getByText('解析完成，请核对字段定义和候选区域',{exact:true}).waitFor({timeout:20000});
  await reviewPage.locator('[data-template-structure] summary').click();
  await reviewPage.locator('[data-template-structure]').getByText('标题 · 项目概况',{exact:true}).waitFor();
  await reviewButton('添加字段 预算').click();
  assert.equal(await reviewPage.getByLabel('字段类型 1',{exact:true}).inputValue(),'number');
  await reviewPage.locator('[data-template-model-review] summary').click();
  const material=await reviewPage.getByLabel('模型审核材料',{exact:true}).inputValue();
  const packet=JSON.parse(material.slice(material.indexOf('以下为数据：\n')+'以下为数据：\n'.length));
  const project=packet.allowedCandidates.find(x=>x.label==='项目名称');
  const proposed={schema:1,sha256:packet.sha256,fields:[{candidate:project.id,key:'project',label:'项目名称',type:'text',required:true,instructions:''}]};
  const proposalBox=reviewPage.getByLabel('模型返回的 JSON 建议',{exact:true});
  await proposalBox.fill(JSON.stringify({...proposed,sha256:'wrong'}));await reviewButton('导入为待审核字段').click();
  await reviewPage.getByText('导入失败：建议格式或文件哈希不匹配',{exact:true}).waitFor();
  await proposalBox.fill(JSON.stringify({...proposed,fields:[{...proposed.fields[0],candidate:'forged#path'}]}));await reviewButton('导入为待审核字段').click();
  await reviewPage.getByText('导入失败：存在未知、重复、已绑定或格式无效的候选字段；建议未应用',{exact:true}).waitFor();
  await proposalBox.fill(JSON.stringify(proposed));await reviewButton('导入为待审核字段').click();
  await reviewPage.getByText('已导入 1 个待审核字段，尚未发布。请逐项核对。',{exact:true}).waitFor();
  assert.equal(await reviewPage.getByLabel('字段键 2',{exact:true}).inputValue(),'project');
  assert(!(await publish({action:'batch-candidates'})).items.some(x=>x.name==='p1-project.docx'));
  await reviewButton('发布模板').click();
  await reviewPage.getByText('已发布 p1-project.docx · 版本 1',{exact:true}).waitFor({timeout:20000});
  const published=(await publish({action:'batch-candidates'})).items.find(x=>x.name==='p1-project.docx');
  assert.equal(published.fieldDefinitions.length,2);assert(published.fieldDefinitions.some(d=>d.key==='project'&&d.candidate===project.id));
  assert(published.fieldDefinitions.some(d=>d.label==='预算'&&d.type==='number'));
  const values=Object.fromEntries(published.fieldDefinitions.map(d=>[d.key,d.key==='project'?'智能制造':'250']));
  const generated=await generate(config,{id:published.id,sha256:published.sha256,version:published.version,values});
  const filled=execFileSync('python3',['-I','-B','-c','import zipfile,sys;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("word/document.xml"))',generated.path]).toString('utf8');
  assert(filled.includes('项目名称：智能制造')&&filled.includes('>250<'));
  assert(filled.includes('>日期<'));
  assert.equal((await publish({action:'download',library:packet.library??(await publish({action:'list'})).library,id:published.id,expectedVersion:1})).data,fixtureDocx.toString('base64'));
  await reviewPage.close();
  console.log('P1 REAL CHROMIUM REVIEW: structural navigation, local suggestions, stale/forged proposal rejection, explicit draft import and publish passed.');
  // M1: only the owner-selected region of an existing filled report.
  const deriveXml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:sz w:val="72"/><w:color w:val="FF0000"/></w:rPr><w:t>固定红头</w:t></w:r></w:p><w:p><w:r><w:rPr><w:sz w:val="32"/></w:rPr><w:t>历史内容</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>';
  const deriveDocx=execFileSync('python3',['-I','-B','-c','import io,zipfile,sys\nbuf=io.BytesIO()\nwith zipfile.ZipFile(buf,"w",zipfile.ZIP_DEFLATED) as z:\n z.writestr("[Content_Types].xml","<Types/>")\n z.writestr("word/document.xml",sys.argv[1])\nsys.stdout.buffer.write(buf.getvalue())',deriveXml]);
  const derivePage=await browser.newPage();derivePage.on('dialog',d=>d.accept());derivePage.on('pageerror',e=>errors.push(String(e)));
  const deriveButton=name=>derivePage.getByRole('button',{name,exact:true});
  await derivePage.goto(origin);await derivePage.locator('[data-template-categories]').waitFor();
  await derivePage.locator('input[type=file]').last().setInputFiles({name:'m1-existing.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:deriveDocx});
  await derivePage.getByLabel('分类',{exact:true}).fill('M1派生');await deriveButton('解析模板').click();
  await derivePage.getByText('解析完成，请核对字段定义和候选区域',{exact:true}).waitFor({timeout:20000});
  const loc='word/document.xml#paragraph:2',region=derivePage.getByLabel('派生区域 '+loc,{exact:true});
  assert.equal(await region.isChecked(),false);assert.equal(await derivePage.getByLabel('派生区域 word/document.xml#paragraph:1',{exact:true}).isChecked(),false);
  await derivePage.locator('[data-style-profile] > summary').click();await derivePage.getByText(/节 1：595.3 × 841.9 pt/).waitFor();
  await region.check();await derivePage.getByLabel('派生区域名称 '+loc,{exact:true}).fill('业务正文');
  await deriveButton('发布模板').click();await derivePage.getByText('已发布 m1-existing.docx · 版本 1',{exact:true}).waitFor({timeout:20000});
  const approved=(await publish({action:'batch-candidates'})).items.find(x=>x.name==='m1-existing.docx');assert.equal(approved.deriveRegionCount,1);assert.equal(approved.derivePolicy,undefined);
  const current=await publish({action:'analyze-existing',library:(await publish({action:'list'})).library,id:approved.id,expectedVersion:1});
  const [reviewed]=current.derivePolicy.regions;assert.equal(reviewed.location,loc);assert.equal(reviewed.label,'业务正文');
  const derived=await generate(config,{id:approved.id,sha256:approved.sha256,version:1,mode:'derive',edits:[{location:loc,sourceSha256:reviewed.sourceSha256,text:'新的业务正文'}]});
  const derivedXml=execFileSync('python3',['-I','-B','-c','import zipfile,sys;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("word/document.xml"))',derived.path]).toString('utf8');
  assert(derivedXml.includes('固定红头')&&derivedXml.includes('新的业务正文')&&!derivedXml.includes('历史内容'));
  await deriveButton('解析模板').click();await derivePage.getByText('解析完成，请核对字段定义和候选区域',{exact:true}).waitFor({timeout:20000});
  assert.equal(await region.isChecked(),true);
  await derivePage.close();console.log('M1 REAL CHROMIUM: style preview, default deny, explicit region review, publish and actual derive PASS');
  // M2: real PDF parser, explicit review, download, and no automatic registry write.
  assert(config.pdfTextPath,'M2 CI requires approved local Poppler fixture');
  const m2Pdf=execFileSync('python3',['-I','-B','-c',[
    'import sys',
    'stream=b"BT /F1 14 Tf 72 740 Td (Fixed heading) Tj 0 -36 Td (Old report) Tj ET"',
    'objs=[b"<< /Type /Catalog /Pages 2 0 R >>",b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",b"<< /Length "+str(len(stream)).encode()+b" >>\\nstream\\n"+stream+b"\\nendstream"]',
    'out=bytearray(b"%PDF-1.4\\n"); offsets=[]',
    'for i,o in enumerate(objs,1): offsets.append(len(out)); out.extend(str(i).encode()+b" 0 obj\\n"+o+b"\\nendobj\\n")',
    'x=len(out);out.extend(b"xref\\n0 6\\n0000000000 65535 f \\n")',
    'for pos in offsets: out.extend(f"{pos:010d} 00000 n \\n".encode())',
    'out.extend(f"trailer\\n<< /Size 6 /Root 1 0 R >>\\nstartxref\\n{x}\\n%%EOF\\n".encode());sys.stdout.buffer.write(out)'
  ].join('\n')]);
  const m2=await browser.newPage();m2.on('dialog',d=>d.accept());m2.on('pageerror',e=>errors.push(String(e)));
  await m2.goto(origin);await m2.locator('[data-template-categories]').waitFor();
  await m2.locator('input[type=file]').last().setInputFiles({name:'m2-source.pdf',mimeType:'application/pdf',buffer:m2Pdf});
  await m2.getByRole('button',{name:'解析 PDF 正文',exact:true}).click();
  await m2.getByLabel('区域 p1-l1',{exact:true}).waitFor({timeout:30000});
  const m2Generate=m2.getByRole('button',{name:'生成并下载待审核 Word 骨架',exact:true});
  assert(await m2Generate.isDisabled());
  await m2.getByLabel('区域 p1-l1',{exact:true}).selectOption('fixed');
  await m2.getByLabel('区域 p1-l2',{exact:true}).selectOption('variable');
  assert(await m2Generate.isDisabled());
  await m2.getByLabel('字段键',{exact:true}).fill('report');
  const m2Download=m2.waitForEvent('download');await m2Generate.click();
  const m2File=await m2Download;
  assert.equal(m2File.suggestedFilename(),'m2-source-skeleton.docx');
  const m2Xml=execFileSync('python3',['-I','-B','-c','import zipfile,sys;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("word/document.xml"))',await m2File.path()]).toString('utf8');
  assert(m2Xml.includes('Fixed heading')&&m2Xml.includes('{{report}}')&&!m2Xml.includes('Old report'));
  assert(!(await publish({action:'batch-candidates'})).items.some(x=>x.name.startsWith('m2-source')));
  await m2.close();console.log('M2 REAL CHROMIUM: actual PDF preview, explicit review, download and no auto-publish PASS');
  // M3: measured layout preview and explicit rule verification; no edits.
  const m3=await browser.newPage();m3.on('dialog',d=>d.accept());m3.on('pageerror',e=>errors.push(String(e)));
  await m3.goto(origin);await m3.getByRole('button',{name:'版式工具',exact:true}).click();
  await m3.locator('[data-layout-verify]').waitFor();
  const m3Panel=m3.locator('[data-layout-verify]');
  const makePdf=async(second)=>execFileSync('python3',['-I','-B','-c',[
    'import sys',
    'second=sys.argv[1]',
    'stream=(b"BT /F1 14 Tf 72 740 Td (Fixed heading) Tj 0 -36 Td ("+second.encode()+b") Tj 0 -36 Td (Shared body) Tj ET")',
    'objs=[b"<< /Type /Catalog /Pages 2 0 R >>",b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",b"<< /Length "+str(len(stream)).encode()+b" >>\\nstream\\n"+stream+b"\\nendstream"]',
    'out=bytearray(b"%PDF-1.4\\n"); offsets=[]',
    'for i,o in enumerate(objs,1): offsets.append(len(out)); out.extend(str(i).encode()+b" 0 obj\\n"+o+b"\\nendobj\\n")',
    'x=len(out);out.extend(b"xref\\n0 6\\n0000000000 65535 f \\n")',
    'for pos in offsets: out.extend(f"{pos:010d} 00000 n \\n".encode())',
    'out.extend(f"trailer\\n<< /Size 6 /Root 1 0 R >>\\nstartxref\\n{x}\\n%%EOF\\n".encode());sys.stdout.buffer.write(out)'
  ].join('\n'),second]);
  const m3Source=await makePdf('Old report'),m3Output=await makePdf('New report');
  const m3Library=(await publish({action:'list'})).library;
  const registeredM3=await publishRegistry(config.templateDir,{meta:{name:'m3-layout-source.pdf',category:'M3'},bytes:m3Source});
  const m3RegisteredSnapshot=await publish({action:'batch-candidates'});
  assert(m3RegisteredSnapshot.items.some(item=>item.id===registeredM3.id),'registered M3 source must be visible to the management API');
  await m3.reload();await m3.locator('[data-template-categories]').waitFor();
  await m3.getByRole('button',{name:'版式工具',exact:true}).click();await m3Panel.waitFor();
  await m3Panel.getByRole('button',{name:'刷新已注册模板',exact:true}).click();
  await m3Panel.locator('select').first().selectOption(registeredM3.id,{timeout:20000});
  await m3Panel.locator('input[type=file]').nth(0).setInputFiles({name:'source.pdf',mimeType:'application/pdf',buffer:m3Source});
  await m3Panel.locator('input[type=file]').nth(1).setInputFiles({name:'output.pdf',mimeType:'application/pdf',buffer:m3Output});
  await m3Panel.getByRole('button',{name:'测量并读取版式证据',exact:true}).click();
  await m3Panel.getByText(/原稿 1 页；生成稿 1 页/).waitFor({timeout:30000});
  assert.equal(await m3Panel.locator('img[alt="原稿第一页预览"]').count(),1);
  assert.equal(await m3Panel.locator('img[alt="生成稿第一页预览"]').count(),1);
  await m3.setViewportSize({width:360,height:840});
  assert(await m3.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await m3Panel.getByLabel('固定锚点（每行一条，文本必须在原稿中唯一出现）',{exact:true}).fill('Fixed heading');
  await m3Panel.getByLabel('流动内容锚点（每行一条；原稿和生成稿均需出现，但允许位置变化）',{exact:true}).fill('Shared body');
  await m3Panel.getByLabel('相对位置规则（每行：上方锚点ID,下方锚点ID,最小间距pt）',{exact:true}).fill('anchor_1,flow_1,0');
  await m3Panel.getByLabel('禁止残留文本（每行一条，生成稿中出现即失败）',{exact:true}).fill('Old report');
  await m3Panel.getByLabel('固定锚点坐标容差（pt，应用于全部锚点）',{exact:true}).fill('3.5');
  await m3Panel.getByRole('button',{name:'保存为模板版式规则',exact:true}).click();
  await m3Panel.getByText(/已保存规则修订：1/).waitFor({timeout:20000});
  await m3Panel.getByRole('button',{name:'读取该模板已保存规则',exact:true}).click();
  assert.equal(await m3Panel.locator('textarea').nth(1).inputValue(),'Shared body');
  await m3Panel.getByRole('button',{name:'执行只读版式验证',exact:true}).click();
  await m3Panel.getByText('验证结果：通过',{exact:true}).waitFor({timeout:30000});
  await m3Panel.locator('textarea').last().fill('New report');
  await m3Panel.getByRole('button',{name:'执行只读版式验证',exact:true}).click();
  await m3Panel.getByText('验证结果：失败',{exact:true}).waitFor({timeout:30000});
  await m3.close();console.log('M3 REAL CHROMIUM: measured PDF evidence, fixed anchor and forbidden residual pass/fail verified.');
  // M3: owner-reviewed, hash-bound DOCX paragraph formatting correction.
  const correctionLibrary=(await publish({action:'list'})).library;
  const correctionPreview=await publish({action:'layout-correct-preview',library:correctionLibrary,name:'m3-correct-source.docx',data:deriveDocx.toString('base64')});
  assert.equal(correctionPreview.paragraph_count,2);
  const correctionPolicy={schema:1,source_sha256:correctionPreview.source_sha256,corrections:[{paragraph:1,text_sha256:correctionPreview.paragraphs[0].text_sha256,alignment:'center',space_after_pt:12}]};
  const correctPage=await browser.newPage();correctPage.on('dialog',d=>d.accept());correctPage.on('pageerror',e=>errors.push(String(e)));
  await correctPage.goto(origin);await correctPage.locator('[data-template-categories]').waitFor();
  await correctPage.getByRole('button',{name:'版式工具',exact:true}).click();
  await correctPage.getByRole('button',{name:'段落修正',exact:true}).click();
  const correctPanel=correctPage.locator('[data-layout-correct]');
  await correctPanel.locator('input[type=file]').setInputFiles({name:'m3-correct-source.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:deriveDocx});
  await correctPanel.getByRole('button',{name:'读取段落及文本校验值',exact:true}).click();
  await correctPanel.getByText(/顶层段落：2/).waitFor({timeout:20000});
  await correctPanel.getByRole('button',{name:'加入当前段落修正规则',exact:true}).click();
  await correctPage.getByRole('alert').filter({hasText:'请至少选择一种格式属性'}).waitFor();
  await correctPanel.locator('select').nth(1).selectOption('center');
  await correctPanel.locator('input[type=number]').nth(1).fill('12');
  await correctPanel.getByRole('button',{name:'加入当前段落修正规则',exact:true}).click();
  const guidedPolicy=JSON.parse(await correctPanel.locator('textarea').inputValue());
  assert.deepEqual(guidedPolicy.corrections,[correctionPolicy.corrections[0]]);
  await correctPanel.getByRole('button',{name:'移除',exact:true}).click();
  assert(await correctPanel.getByRole('button',{name:'应用修正并下载新 DOCX',exact:true}).isDisabled());
  await correctPanel.getByRole('button',{name:'加入当前段落修正规则',exact:true}).click();
  const correctionDownloadPromise=correctPage.waitForEvent('download');
  await correctPanel.getByRole('button',{name:'应用修正并下载新 DOCX',exact:true}).click();
  const correctionDownload=await correctionDownloadPromise;
  assert.equal(correctionDownload.suggestedFilename(),'m3-correct-source-corrected.docx');
  const correctionReadback=JSON.parse(execFileSync('python3',['-I','-B','-c','import zipfile,xml.etree.ElementTree as ET,json,sys; r=ET.fromstring(zipfile.ZipFile(sys.argv[1]).read("word/document.xml")); n={"w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main"}; p=r.find(".//w:body/w:p",n); ppr=p.find("w:pPr",n); jc=ppr.find("w:jc",n); sp=ppr.find("w:spacing",n); text="".join(t.text or "" for t in p.findall(".//w:t",n)); print(json.dumps({"text":text,"alignment":jc.attrib.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val"),"after":int(sp.attrib["{http://schemas.openxmlformats.org/wordprocessingml/2006/main}after"])/20}))',await correctionDownload.path()]).toString());
  assert.equal(correctionReadback.text,'固定红头');assert.equal(correctionReadback.alignment,'center');assert(Math.abs(correctionReadback.after-12)<0.1);
  assert(!(await publish({action:'batch-candidates'})).items.some(x=>x.name==='m3-correct-source-corrected.docx'));
  await correctPage.close();console.log('M3 REAL CHROMIUM: explicit DOCX correction, independent read-back and no auto-publish PASS');
  // Use a separate registry so no pre-existing MD or DOCX can hide the PDF-only case.
  config.templateDir=join(dir,'pdf-only');
  await mkdir(config.templateDir);
  const pdfEntry=await publishRegistry(config.templateDir,{meta:{name:'registered.pdf',category:'已登记'},bytes:m2Pdf});
  const tools=await browser.newPage({acceptDownloads:true,viewport:{width:360,height:840}});
  tools.on('dialog',d=>d.accept());tools.on('pageerror',e=>errors.push(String(e)));
  const toolButton=name=>tools.getByRole('button',{name,exact:true});
  const fits=async()=>{
    assert(await tools.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'page overflows the settings pane');
    assert.doesNotMatch(await tools.locator('[data-template-center-page]').innerText(),/\bM[1-9]\d*\b/);
  };
  await tools.goto(origin);await tools.locator('[data-template-categories]').waitFor();
  await fits();
  await toolButton('打开分类 已登记').click();
  await toolButton('转为 Word registered.pdf').waitFor();
  await toolButton('模板族').click();
  const family=tools.locator('[data-template-families]');
  const notice=family.locator('[data-family-notice]');
  await notice.getByText(/库中有 1 份 PDF/).waitFor();
  await toolButton('刷新参考模板与模板族').click();
  await tools.getByText('已刷新，共 1 份已注册模板。',{exact:true}).waitFor();
  assert.equal(await family.getByRole('checkbox').count(),0);
  await fits();
  await toolButton('从模板库选择 PDF 转 Word').click();
  const pdfPanel=tools.locator('[data-pdf-convert]');
  await pdfPanel.waitFor();
  assert.equal(await pdfPanel.getByLabel('已注册的 PDF',{exact:true}).inputValue(),pdfEntry.id);
  await toolButton('解析 PDF 正文').click();
  await pdfPanel.getByLabel('区域 p1-l1',{exact:true}).selectOption('fixed');
  const exportWord=toolButton('生成并下载待审核 Word 骨架');
  assert(await exportWord.isDisabled());
  await pdfPanel.getByLabel('区域 p1-l2',{exact:true}).selectOption('variable');
  await pdfPanel.getByLabel('字段键',{exact:true}).fill('summary');
  await fits();
  const downloading=tools.waitForEvent('download');
  await exportWord.click();
  const downloaded=await downloading;
  assert.equal(downloaded.suggestedFilename(),'registered-skeleton.docx');
  const registeredXml=execFileSync('python3',['-I','-B','-c','import zipfile,sys;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("word/document.xml"))',await downloaded.path()]).toString();
  assert(registeredXml.includes('{{summary}}')&&registeredXml.includes('Fixed heading')&&!registeredXml.includes('Old report'));
  const afterExport=await publish({action:'batch-candidates'});
  assert.deepEqual(afterExport.items.map(x=>[x.id,x.version,x.sha256]),[[pdfEntry.id,1,pdfEntry.sha256]]);
  await toolButton('返回模板管理').click();
  await toolButton('转为 Word registered.pdf').click();
  await pdfPanel.waitFor();
  assert.equal(await pdfPanel.getByLabel('已注册的 PDF',{exact:true}).inputValue(),pdfEntry.id);
  await toolButton('模板族').click();await notice.waitFor();
  for(const name of ['a.md','b.md'])await publishRegistry(config.templateDir,{meta:{name,category:'报告'},bytes:Buffer.from('# 项目概况\n\n项目背景')});
  await toolButton('刷新参考模板与模板族').click();
  await toolButton('全选当前列表').click();
  assert.equal(await family.locator('input:checked').count(),2);
  await toolButton('分析所选模板').click();
  await family.getByLabel('模板族名称',{exact:true}).fill('项目报告');
  await fits();
  await toolButton('保存已审核模板族').click();
  await tools.getByText(/已保存模板族 项目报告/).waitFor();
  assert.equal((await publish({action:'family-list',library:afterExport.library})).families.length,1);
  for(let i=0;i<19;i++)await publishRegistry(config.templateDir,{meta:{name:'sample-'+i+'.txt',category:'资料'},bytes:Buffer.from('content')});
  await toolButton('刷新参考模板与模板族').click();
  await toolButton('选择前 20 份').click();
  assert.equal(await family.locator('.tc-choices input:checked').count(),20);
  assert.equal(await family.locator('.tc-choices input:disabled').count(),1);
  for(const [title,selector] of [['版式工具','[data-layout-verify]'],['段落修正','[data-layout-correct]'],['批量操作','[data-template-batch-add]'],['批量替换','[data-template-batch]'],['运行配置','form']]){
    await toolButton(title).click();await tools.locator(selector).first().waitFor();await fits();
  }
  await tools.close();
  console.log('REAL CHROMIUM: narrow navigation, registered PDF review/export, family refresh, analysis, save and selection limits PASS');
  // A narrower host settings pane should not cause page-wide horizontal overflow.
  await page.setViewportSize({width:520,height:900});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  assert.deepEqual(errors,[]);

  console.log('REAL CHROMIUM/REACT: integrated slot, list/search/filter, upload, metadata edit, new file version, download bytes, history restore, health/config tabs and carrier hook passed.');
}finally{
  await browser?.close();
  if(server)await new Promise(ok=>{server.close(ok);server.closeAllConnections();});
  await rm(dir,{recursive:true,force:true});
}
