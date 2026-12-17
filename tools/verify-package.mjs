// Run on a build/test machine. The pnpm store and cache are deliberately empty.
import {spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {harnessRange} from './compatibility.mjs';
export function run(exe,args,options={}){
  const p=spawnSync(exe,args,{encoding:'utf8',maxBuffer:8*1024*1024,timeout:180000,windowsHide:true,...options});
  if(p.error||p.status!==0)throw Error('Command failed: '+args.slice(0,3).join(' ')+'\n'+String(p.error?.message??p.stderr??'')+'\n'+String(p.stdout??''));
  return p.stdout;
}
export async function verifyPackage(tgz,pnpmCli,pythonPath,{bundledPython=false,nodeExe=process.execPath}={}){
  const dir=await mkdtemp(join(tmpdir(),'dsh-template-offline-'));
  try{
    const project=join(dir,'consumer'),store=join(dir,'store'),cache=join(dir,'cache'),config=join(dir,'config');
    await mkdir(project);await mkdir(config);await writeFile(join(project,'package.json'),'{"name":"offline-consumer","version":"1.0.0","private":true}');
    const env={...process.env,npm_config_offline:'true',npm_config_registry:'http://127.0.0.1:9/',npm_config_fetch_retries:'0',npm_config_audit:'false',npm_config_fund:'false',npm_config_cache:cache,XDG_CACHE_HOME:cache,XDG_CONFIG_HOME:config,COREPACK_ENABLE_NETWORK:'0',CI:'true'};
    run(nodeExe,[pnpmCli,'--dir',project,'--store-dir',store,'--offline','--ignore-scripts','add',resolve(tgz)],{env,cwd:project});
    const installed=join(project,'node_modules','dsh-template-center');
    const packageManifest=JSON.parse(await readFile(join(installed,'package.json'),'utf8'));
    assert.equal(packageManifest.engines?.dsh,harnessRange,'Packed plugin must match the explicit compatibility matrix');
    const readme=await readFile(join(installed,'README.md'),'utf8');
    assert.match(packageManifest.description,/企业模板中心/);
    for(const section of ['快速开始','批量新增','批量替换','智能体使用示例','运行配置','安装、升级与排错'])assert(readme.includes(section),'Packed usage guide missing: '+section);
    assert.doesNotMatch(readme,/开发进度|发布门槛|开发候选|ADR-\d|compatibility-gate|CHANGELOG\.md|docs\/progress\.md/,'Plugin introduction must contain user instructions only');
    assert([...readme].length<=1500,'Plugin introduction must stay concise (at most 1500 Unicode characters)');
    for(const heading of ['快速开始','功能入口','支持格式','智能体使用示例','使用须知','安装、升级与排错'])assert(readme.split(/\r?\n/).includes('## '+heading),'Missing home introduction section: '+heading);
    assert.match(readme,/docs\/user-guide\.md/,'Home must point to the offline user guide');
    assert.match(await readFile(join(installed,'docs','user-guide.md'),'utf8'),/^# 企业模板中心使用手册/,'Detailed user guide must be included in the installed package');
    const skill=await readFile(join(installed,'skills','enterprise-template','SKILL.md'),'utf8');
    assert.match(skill,/name: enterprise-template/);
    for(const name of ['template_search','template_detail','template_analyze','template_generate'])assert(skill.includes('`'+name+'`'),'Packed Skill missing explicit tool: '+name);
    for(const mode of ['fill','derive','copy'])assert(skill.includes('mode: "'+mode+'"'),'Packed Skill missing generation mode: '+mode);
    assert.match(skill,/调用 `template_generate`/,'Packed Skill must explicitly instruct generation');
    const {Config,apply}=await import(pathToFileURL(join(installed,'index.js')).href);
    const templateDir=join(dir,'templates'),outputDir=join(dir,'output');await mkdir(templateDir);await writeFile(join(templateDir,'offline.md'),'{{topic}}');
    const configValue=Config({templateDir,outputDir,pythonPath:bundledPython?'':pythonPath});const tools=new Map();apply({tools:{register:t=>tools.set(t.name,t)}},configValue);
    const call=(name,args={})=>tools.get(name).execute(args);
    const ready=await call('template_health');assert.equal(ready.office_ready,true,JSON.stringify(ready));if(bundledPython)assert.equal(ready.python.source,'bundled');
    const {templates}=await call('template_search',{query:'offline'});assert.equal(templates.length,1);
    const detail=await call('template_detail',{id:templates[0].id});assert.deepEqual(detail.fields,['topic']);assert.equal(detail.fieldDefinitions[0].key,'topic');
    const analysis=await call('template_analyze',{id:detail.id});assert.deepEqual(analysis.fields,['topic']);assert.equal(analysis.content_is_untrusted,true);
    const out=await call('template_generate',{id:detail.id,sha256:detail.sha256,values:{topic:'OFFLINE_OK'}});assert.equal(await readFile(out.path,'utf8'),'OFFLINE_OK');
    const textQuality=JSON.parse(await readFile(out.quality_path,'utf8'));assert.equal(textQuality.status,'structural_pass');assert.equal(textQuality.output_sha256,out.output_sha256);
    // Validate all three Office formats via actual installed renderer and tool calls.
    const make=String.raw`import sys,zipfile,pathlib
root=pathlib.Path(sys.argv[1])
for ext,name,xml in [('docx','word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>{{topic}}</w:t></w:r></w:p></w:document>'),('xlsx','xl/worksheets/sheet1.xml','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row><c t="inlineStr"><is><t>{{topic}}</t></is></c></row></sheetData></worksheet>'),('pptx','ppt/slides/slide1.xml','<a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:r><a:t>{{topic}}</a:t></a:r></a:p>')]:
 with zipfile.ZipFile(root/('offline.'+ext),'w') as z:
  z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'); z.writestr(name,xml)
  if ext=='xlsx': z.writestr('xl/workbook.xml','<workbook/>')
  if ext=='pptx': z.writestr('ppt/presentation.xml','<presentation/>')
`;
    run(pythonPath,['-I','-B','-c',make,templateDir]);
    for(const format of ['docx','xlsx','pptx']){
      const {templates}=await call('template_search',{query:'offline',format});assert.equal(templates.length,1);const d=await call('template_detail',{id:templates[0].id});assert.deepEqual(d.fields,['topic'],d.warning);const out=await call('template_generate',{id:d.id,sha256:d.sha256,values:{topic:'OFFLINE_OK'}});
      run(pythonPath,['-I','-B','-c','import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert any(b"OFFLINE_OK" in z.read(n) for n in z.namelist() if n.endswith(".xml"))',out.path]);
    }
    // Prove PDF dependencies and worker are present in the actually installed
    // archive, with no reliance on a global npm registry/cache.
    const req=createRequire(pathToFileURL(join(installed,'package.json')));
    const {PDFDocument}=req('pdf-lib');const pdf=await PDFDocument.create(),page=pdf.addPage();
    const form=pdf.getForm(),text=form.createTextField('Project');text.addToPage(page,{x:20,y:40,width:200,height:24});
    const pdfBytes=Buffer.from(await pdf.save());
    const {analyzeBytes,defaultDefinitions}=await import(pathToFileURL(join(installed,'src/analysis.js')).href);
    const {publish}=await import(pathToFileURL(join(installed,'src/registry.js')).href);
    const report=await analyzeBytes(configValue,'pdf',pdfBytes);assert.equal(report.candidates.length,1,JSON.stringify(report));
    const candidate=report.candidates[0],item=await publish(templateDir,{meta:{name:'offline-form.pdf',category:'pdf'},bytes:pdfBytes,fieldDefinitions:[{key:'project',label:'Project',type:'text',required:true,instructions:'',candidate:candidate.id}]});
    const pdfOut=await call('template_generate',{id:item.id,sha256:item.sha256,version:item.version,values:{project:'OFFLINE_PDF_OK'}});
    assert.equal((await PDFDocument.load(await readFile(pdfOut.path))).getForm().getTextField('Project').getText(),'OFFLINE_PDF_OK');
    assert.equal(ready.pdf_ready,true);
    if(bundledPython){
      if(!ready.docx_layout_ready){
        const {documentTool}=await import(pathToFileURL(join(installed,'src/document-tools.js')).href);
        const office=await documentTool({},'sofficePath');
        console.log('Bundled Office probe:',run(office.path,['--headless','--version'],{timeout:30000}));
      }
      assert(ready.pdf_text_ready&&ready.docx_layout_ready&&ready.preview_ready,JSON.stringify(ready.document_tools));
      for(const t of Object.values(ready.document_tools))assert(t.ready&&t.source==='bundled',JSON.stringify(t));
      const chinese=await call('template_generate',{id:item.id,sha256:item.sha256,version:item.version,values:{project:'项目审批'}});
      assert.equal((await PDFDocument.load(await readFile(chinese.path))).getForm().getTextField('Project').getText(),'项目审批');
      const {pdfSkeleton}=await import(pathToFileURL(join(installed,'src/pdf-skeleton.js')).href);
      const {layoutEvidence}=await import(pathToFileURL(join(installed,'src/layout-evidence.js')).href);
      const source=await PDFDocument.create();
      source.addPage().drawText('Registered PDF',{x:60,y:740,size:14});
      const bytes=Buffer.from(await source.save());
      const preview=await pdfSkeleton({},bytes);
      assert.equal(preview.report.status,'text_layer_preview');
      assert.equal(preview.report.fonts.status,'document_inventory');
      assert(preview.review_example.regions.length);
      const docx=await pdfSkeleton({},bytes,{...preview.review_example,confirm:true,
        regions:preview.review_example.regions.map(({id,text_sha256})=>({id,text_sha256,role:'fixed'}))});
      for(const [format,data] of [['pdf',bytes],['docx',docx]]){
        const evidence=await layoutEvidence({},data,'a.'+format,data,'b.'+format,undefined,{includeVisual:true});
        for(const side of [evidence.source,evidence.output]){
          assert(side.pages.some(p=>p.lines.some(l=>l.text.includes('Registered PDF'))),JSON.stringify(side.pages));
          assert(side.visual_preview_png_base64,'Missing bundled page preview for '+format+' '+side.visual_preview_status+' '+(side.visual_preview_error_type??''));
        }
      }
      console.log('OFFLINE DOCUMENTS PASS: bundled binaries, empty config, Chinese form, PDF text, fonts, PDF to Word, DOCX rendering and page previews');
    }
    const q=JSON.parse(await readFile(pdfOut.quality_path,'utf8'));assert.equal(q.status,'structural_pass');assert.equal(q.validation.kind,'pdf_acroform');assert.equal(q.output_sha256,pdfOut.output_sha256);
    // M1 bundled Python, no additional dependencies or font service.
    const deriveXml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Fixed</w:t></w:r></w:p><w:p><w:r><w:t>Old report</w:t></w:r></w:p><w:sectPr/></w:body></w:document>';
    run(pythonPath,['-I','-B','-c','import zipfile,sys\nwith zipfile.ZipFile(sys.argv[1],"w") as z:\n z.writestr("[Content_Types].xml","<Types/>")\n z.writestr("word/document.xml",sys.argv[2])',join(dir,'derive.docx'),deriveXml]);
    const deriveBytes=await readFile(join(dir,'derive.docx')),deriveReport=await analyzeBytes(configValue,'docx',deriveBytes);
    const region=deriveReport.deriveCandidates.find(c=>c.text==='Old report');assert(region);
    const deriveItem=await publish(templateDir,{meta:{name:'derive.docx',category:'word'},bytes:deriveBytes,fieldDefinitions:[],derivePolicy:{schema:1,sha256:deriveReport.sha256,regions:[{location:region.location,sourceSha256:region.sourceSha256,label:'Report',instructions:''}]}});
    const deriveDetail=await call('template_detail',{id:deriveItem.id});assert(deriveDetail.modes.includes('derive'));
    const deriveOut=await call('template_generate',{id:deriveItem.id,sha256:deriveItem.sha256,version:1,mode:'derive',edits:[{location:region.location,sourceSha256:region.sourceSha256,text:'OFFLINE_DERIVE_OK'}]});
    assert.equal(JSON.parse(await readFile(deriveOut.quality_path,'utf8')).validation.protected_markup_preserved,true);
    run(pythonPath,['-I','-B','-c','import sys,zipfile; x=zipfile.ZipFile(sys.argv[1]).read("word/document.xml");assert b"Fixed" in x and b"OFFLINE_DERIVE_OK" in x and b"Old report" not in x',deriveOut.path]);
    console.log('Offline pnpm install (empty store, unreachable registry), package import and tool smoke passed');
  }finally{await rm(dir,{recursive:true,force:true});}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [tgz,pnpmCli,pythonPath,mode]=process.argv.slice(2);
  try{if(!tgz||!pnpmCli||!pythonPath||mode!=='bundled')throw Error('Expected TGZ, pnpm CLI, Python path and bundled mode');await verifyPackage(tgz,pnpmCli,pythonPath,{bundledPython:true});}catch(e){console.error(e.stack);process.exitCode=1;}
}
