import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {scan,load,generate} from '../src/core.js';
import {buildQuality} from '../src/quality.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'quality-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const config={templateDir:join(root,'templates'),outputDir:join(root,'out')};
 await mkdir(config.templateDir);await mkdir(config.outputDir);return config;
}
test('P4 report is hash-bound, contains no field values and preserves literal data',async t=>{
 const c=await fixture(t),name='report.md',source=Buffer.from('# {{topic}}');
 await writeFile(join(c.templateDir,name),source);
 const [item]=await scan(c.templateDir);const d=await load(c.templateDir,item.id);
 const secret='PRIVATE_LITERAL_{{not_a_field}}';
 const g=await generate(c,{id:item.id,sha256:d.sha256,values:{topic:secret}});
 const bytes=await readFile(g.path),r=await readFile(g.quality_path,'utf8'),report=JSON.parse(r);
 assert.equal(bytes.toString(),'# '+secret);assert.equal(report.output_sha256,hash(bytes));
 assert.equal(g.output_sha256,report.output_sha256);assert.equal(report.template_sha256,d.sha256);
 assert.equal(report.status,'structural_pass');assert.equal(report.submitted_field_count,1);
 assert.equal(report.visual_review_required,false);assert.equal(report.business_review_required,true);
 assert(!r.includes('PRIVATE_LITERAL'));assert.deepEqual(await readFile(join(c.templateDir,name)),source);
 const before=await readdir(c.outputDir);
 await assert.rejects(generate(c,{id:item.id,sha256:d.sha256,values:{unknown:'x'}}));
 await assert.rejects(generate(c,{id:item.id,sha256:'stale',values:{topic:'x'}}));
 assert.deepEqual(await readdir(c.outputDir),before);
});
test('P4 copy-only report does not certify format or content',async t=>{
 const c=await fixture(t),bytes=Buffer.from([0,1,255]);await writeFile(join(c.templateDir,'raw.pdf'),bytes);
 const [item]=await scan(c.templateDir),d=await load(c.templateDir,item.id);
 const g=await generate(c,{id:item.id,sha256:d.sha256});
 const q=JSON.parse(await readFile(g.quality_path,'utf8'));
 assert.equal(q.status,'byte_copy_verified');assert.equal(q.validation.byte_identical,true);
 assert(q.warnings.some(w=>w.code==='copy_not_scanned'));assert.equal(q.visual_review_required,true);
 assert.deepEqual(await readFile(g.path),bytes);
});
test('P4 rejects bad source hash, changed copy, missing renderer and mismatched field count',()=>{
 const source=Buffer.from('x'),base={item:{id:'example',format:'md'},source,output:source,templateSha:hash(source),mode:'copy',fieldCount:0};
 assert.throws(()=>buildQuality({...base,templateSha:'bad'}));
 assert.throws(()=>buildQuality({...base,output:Buffer.from('y')}));
 assert.throws(()=>buildQuality({...base,mode:'fill',fieldCount:1}));
 assert.throws(()=>buildQuality({...base,mode:'fill',fieldCount:1,renderer:{kind:'ooxml',status:'structural_pass',field_count:2}}));
});
