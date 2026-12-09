// Real Chromium + React interaction smoke, with a fixture slot owner and
// HTTP bridge. The independent upstream-harness matrix exercises the actual
// authenticated Connection dispatcher. This is not an Electron product test.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createManagementHandler,MANAGEMENT_PATH} from '../src/manage.js';

const deps=resolve(process.argv[2]);
const req=createRequire(join(deps,'package.json'));
const esbuild=req('esbuild'),{chromium}=req('playwright');
const dir=await mkdtemp(join(tmpdir(),'template-ui-'));
let browser,server;
try{
  const config={templateDir:join(dir,'templates'),outputDir:join(dir,'output'),pythonPath:''};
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
  await page.locator('input[type=file]').setInputFiles({name:'meeting.md',mimeType:'text/markdown',buffer:Buffer.from('{{topic}}')});
  await page.getByLabel('分类',{exact:true}).fill('办公');
  await page.getByLabel('别名（逗号分隔）',{exact:true}).fill('会议纪要');
  await page.getByLabel('用途说明',{exact:true}).fill('初版会议模板');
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
  await page.locator('input[type=file]').setInputFiles({name:'meeting.md',mimeType:'text/markdown',buffer:Buffer.from('v3 {{topic}}')});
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
  console.log('REAL CHROMIUM/REACT: integrated slot, list/search/filter, upload, metadata edit, new file version, download bytes, history restore, health/config tabs and carrier hook passed.');
}finally{
  await browser?.close();
  if(server)await new Promise(ok=>{server.close(ok);server.closeAllConnections();});
  await rm(dir,{recursive:true,force:true});
}
