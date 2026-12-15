import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {roots} from '../src/core.js';
import {publish,registeredLoad,saveLayoutPolicy} from '../src/registry.js';
import {verifyGeneratedTemplate} from '../src/verify-template.js';

function pdf(){
 const stream=Buffer.from('BT /F1 12 Tf 72 740 Td (Agency heading) Tj ET','ascii');
 const objects=[
  Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
  Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
  Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>'),
  Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
  Buffer.concat([Buffer.from('<< /Length '+stream.length+' >>\nstream\n'),stream,Buffer.from('\nendstream')])
 ];
 const chunks=[Buffer.from('%PDF-1.4\n')],offsets=[];let length=chunks[0].length;
 for(let i=0;i<objects.length;i++){offsets.push(length);const part=Buffer.concat([Buffer.from((i+1)+' 0 obj\n'),objects[i],Buffer.from('\nendobj\n')]);chunks.push(part);length+=part.length;}
 const xref=length;let table='xref\n0 6\n0000000000 65535 f \n';for(const pos of offsets)table+=String(pos).padStart(10,'0')+' 00000 n \n';
 chunks.push(Buffer.from(table+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'));
 return Buffer.concat(chunks);
}

test('template_verify accepts only a matching template_generate quality report and in-root output',async t=>{
 const root=await mkdtemp(join(tmpdir(),'template-verify-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const config={templateDir:join(root,'templates'),outputDir:join(root,'output')};
 const dirs=await roots(config),bytes=pdf();
 const published=await publish(dirs.source,{meta:{name:'source.pdf',category:'verification'},bytes,note:'test'});
 const registered=await registeredLoad(dirs.source,published.id);
 const task=join(dirs.output,'task-test');await mkdir(task);
 const outputPath=join(task,'source.pdf');await writeFile(outputPath,bytes);
 const report={schema:1,status:'byte_copy_verified',template_id:registered.item.id,template_version:registered.item.version,
  template_sha256:registered.sha256,format:'pdf',mode:'copy',output_sha256:(await import('node:crypto')).createHash('sha256').update(bytes).digest('hex')};
 const qualityPath=join(task,'quality-report.json');await writeFile(qualityPath,JSON.stringify(report));
 const policy={schema:1,source_sha256:registered.sha256,page_count:'same',anchors:[{id:'agency',text:'Agency heading',tolerance_pt:2,fixed:true}],relations:[],forbidden_text:[]};
 await assert.rejects(verifyGeneratedTemplate(config,{id:registered.item.id,sha256:registered.sha256,version:1,outputPath}),/版式规则/);
 await saveLayoutPolicy(dirs.source,{id:registered.item.id,expectedVersion:1,expectedRevision:0,policy});
 await assert.rejects(verifyGeneratedTemplate(config,{id:registered.item.id,sha256:registered.sha256,version:1,outputPath}),/pdfTextPath/);
 await assert.rejects(verifyGeneratedTemplate(config,{id:registered.item.id,sha256:registered.sha256,version:1,outputPath,policy:{...policy,forbidden_text:['not saved']}}),/不一致/);
 report.output_sha256='0'.repeat(64);await writeFile(qualityPath,JSON.stringify(report));
 await assert.rejects(verifyGeneratedTemplate(config,{id:registered.item.id,sha256:registered.sha256,version:1,outputPath,policy}),/质量报告与当前注册模板/);
 await assert.rejects(verifyGeneratedTemplate(config,{id:registered.item.id,sha256:registered.sha256,version:2,outputPath,policy}),/版本或摘要已变化/);
 const outside=join(root,'outside.pdf');await writeFile(outside,bytes);
 await writeFile(qualityPath,JSON.stringify({...report,output_sha256:'0'.repeat(64)}));
 await assert.rejects(verifyGeneratedTemplate(config,{id:registered.item.id,sha256:registered.sha256,version:1,outputPath:outside,policy}),/输出目录内/);
});
