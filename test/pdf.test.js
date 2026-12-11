import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PDFDocument,PDFName,PDFString} from 'pdf-lib';
import {analyzeBytes,validateDefinitions} from '../src/analysis.js';
import {publish} from '../src/registry.js';
import {detail,generate} from '../src/core.js';
import {fillPdf} from '../src/pdf.js';
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'pdf-forms-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const config={templateDir:join(root,'templates'),outputDir:join(root,'output')};await mkdir(config.templateDir);
 const d=await PDFDocument.create(),page=d.addPage([400,400]),form=d.getForm();
 const text=form.createTextField('Project');text.setText('Original');text.addToPage(page,{x:20,y:320,width:300,height:24});
 const check=form.createCheckBox('Approved');check.addToPage(page,{x:20,y:280,width:20,height:20});
 const choice=form.createDropdown('Department');choice.addOptions(['Research','Finance']);choice.select('Research');choice.addToPage(page,{x:20,y:240,width:250,height:24});
 const unchanged=form.createTextField('Unchanged');unchanged.setText('keep');unchanged.addToPage(page,{x:20,y:200,width:250,height:24});unchanged.enableReadOnly();
 return {root,config,d,bytes:Buffer.from(await d.save())};
}
test('P3 PDF approved fields round-trip, preserve source and reject invalid choices',async t=>{
 const {config,bytes}=await fixture(t),report=await analyzeBytes(config,'pdf',bytes);
 assert.equal(report.status,'needs_review',JSON.stringify(report));assert.equal(report.candidates.length,3);
 const defs=report.suggestions.map(d=>({candidate:d.candidate,key:d.key,label:d.label,type:d.type,required:true,instructions:''}));
 validateDefinitions(report,defs);
 const item=await publish(config.templateDir,{meta:{name:'form.pdf',category:'review'},bytes,fieldDefinitions:defs});
 const d=await detail(config,item.id);assert(d.modes.includes('fill'));
 const values=Object.fromEntries(defs.map(x=>[x.key,x.label==='Project'?'New project':x.label==='Approved'?'true':'Finance']));
 const out=await generate(config,{id:item.id,sha256:item.sha256,version:1,values});
 const quality=JSON.parse(await readFile(out.quality_path,'utf8'));assert.equal(quality.validation.kind,'pdf_acroform');assert.equal(quality.validation.unchanged_supported_fields,1);assert.equal(quality.validation.pages,1);assert.equal(quality.visual_review_required,true);
 const read=await PDFDocument.load(await readFile(out.path)),form=read.getForm();
 assert.equal(form.getTextField('Project').getText(),'New project');
 assert.equal(form.getCheckBox('Approved').isChecked(),true);
 assert.deepEqual(form.getDropdown('Department').getSelected(),['Finance']);
 assert.equal(form.getTextField('Unchanged').getText(),'keep');assert.equal(read.getPageCount(),1);
 assert.equal((await PDFDocument.load(bytes)).getForm().getTextField('Project').getText(),'Original');
 const wrong={...values,[defs.find(x=>x.label==='Department').key]:'Not allowed'};
 await assert.rejects(generate(config,{id:item.id,sha256:item.sha256,version:1,values:wrong}),/选项/);
 const missingFont={...values,[defs.find(x=>x.label==='Project').key]:'研发项目'};
 await assert.rejects(generate(config,{id:item.id,sha256:item.sha256,version:1,values:missingFont}),/字体/);
 await assert.rejects(fillPdf(config,bytes,{},{}),/审核/);
});
test('P3 static and active PDF never offer editable candidates',async t=>{
 const {config,d}=await fixture(t);d.catalog.set(PDFName.of('OpenAction'),d.context.obj({S:'JavaScript',JS:PDFString.of('')}));
 const active=Buffer.from(await d.save());const a=await analyzeBytes(config,'pdf',active);assert.equal(a.status,'copy_only');assert.deepEqual(a.candidates,[]);
 const staticDoc=await PDFDocument.create();staticDoc.addPage();const b=await analyzeBytes(config,'pdf',Buffer.from(await staticDoc.save()));assert.equal(b.status,'copy_only');
});
