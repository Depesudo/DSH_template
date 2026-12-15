import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {publish} from '../src/registry.js';
import {analyzeTemplateFamily,saveTemplateFamily,getTemplateFamily,listTemplateFamilies} from '../src/family.js';

async function fixture(t){
 const base=await mkdtemp(join(tmpdir(),'template-family-'));
 t.after(()=>rm(base,{recursive:true,force:true}));
 const templateDir=join(base,'templates');await mkdir(templateDir);
 return {templateDir,config:{templateDir,outputDir:join(base,'output'),pythonPath:''}};
}
test('M4 aggregates cross-template sections and repeated blocks without conflating category',async t=>{
 const {templateDir,config}=await fixture(t);
 const first=await publish(templateDir,{meta:{name:'admin-a.md',category:'行政'},bytes:Buffer.from('# 一、项目概况\n\n项目背景\n\n## 二、实施方案\n\n实施步骤')});
 const second=await publish(templateDir,{meta:{name:'admin-b.md',category:'研发'},bytes:Buffer.from('# 二、项目概况\n\n项目背景\n\n## 三、实施方案\n\n实施步骤\n\n## 四、风险控制')});
 const members=[first,second].map(x=>({id:x.id,version:x.version,sha256:x.sha256}));
 const analysis=await analyzeTemplateFamily(config,templateDir,{members,preset:'gongwen'});
 assert.equal(analysis.sourceCount,2);assert.equal(analysis.content_is_untrusted,true);
 const section=analysis.candidates.find(x=>x.kind==='section'&&x.label==='项目概况');
 assert(section);assert.equal(section.sourceCount,2);assert.equal(section.frequency,1);assert.equal(section.suggestedRequired,true);
 const block=analysis.candidates.find(x=>x.kind==='key_block'&&x.label==='项目背景');
 assert(block);assert.equal(block.sourceCount,2);
 assert(analysis.hints.some(x=>x.label==='主送机关'&&x.evidence===false));
 const saved=await saveTemplateFamily(config,templateDir,{name:'行政与研发报告族',description:'两份已注册参考模板的共性',preset:'gongwen',
  members,analysisId:analysis.analysisId,sections:[{candidateKey:section.candidateKey,required:true},{candidateKey:block.candidateKey,required:false}],
  exceptions:[{label:'风险控制',reason:'仅部分业务场景适用',sourceIds:[second.id]}],expectedRevision:0,confirm:true});
 assert.equal(saved.revision,1);assert.equal(saved.sources.length,2);assert.equal(saved.sections.length,2);
 assert.equal(saved.sections.find(x=>x.candidateKey===section.candidateKey).required,true);
 assert.equal(saved.exceptions[0].reason,'仅部分业务场景适用');
 assert(saved.hints.some(x=>x.label==='主送机关'&&x.evidence===false));
 const listed=await listTemplateFamilies(templateDir);assert.equal(listed.length,1);assert.equal(listed[0].stale,false);
 const detail=await getTemplateFamily(templateDir,{id:saved.id});assert.equal(detail.sourceStatus.every(x=>!x.stale),true);
 await assert.rejects(saveTemplateFamily(config,templateDir,{id:saved.id,name:saved.name,description:saved.description,preset:'gongwen',
  members,analysisId:analysis.analysisId,sections:[{candidateKey:section.candidateKey,required:false}],exceptions:[],expectedRevision:0,confirm:true}),/其他管理员修改/);
 const changed=await publish(templateDir,{id:second.id,expectedVersion:1,meta:{name:'admin-b.md',category:'研发'},bytes:Buffer.from('# 三、项目概况\n\n项目背景\n\n## 四、实施方案')});
 const stale=await getTemplateFamily(templateDir,{id:saved.id});assert(stale.sourceStatus.some(x=>x.stale));
 await assert.rejects(saveTemplateFamily(config,templateDir,{id:saved.id,name:saved.name,description:saved.description,preset:'gongwen',
  members,analysisId:analysis.analysisId,sections:[{candidateKey:section.candidateKey,required:false}],exceptions:[],expectedRevision:1,confirm:true}),/版本或摘要已变化/);
 const nextMembers=[{id:first.id,version:first.version,sha256:first.sha256},{id:changed.id,version:changed.version,sha256:changed.sha256}];
 const next=await analyzeTemplateFamily(config,templateDir,{members:nextMembers,preset:'gongwen'});
 const nextSection=next.candidates.find(x=>x.kind==='section'&&x.label==='项目概况');
 const updated=await saveTemplateFamily(config,templateDir,{id:saved.id,name:saved.name,description:saved.description,preset:'gongwen',
  members:nextMembers,analysisId:next.analysisId,sections:[{candidateKey:nextSection.candidateKey,required:false}],exceptions:[],expectedRevision:1,confirm:true});
 assert.equal(updated.revision,2);assert.equal((await listTemplateFamilies(templateDir))[0].stale,false);
});
test('M4 rejects insufficient sources, unregistered sources and invented candidate keys',async t=>{
 const {templateDir,config}=await fixture(t);
 const first=await publish(templateDir,{meta:{name:'one.md',category:'x'},bytes:Buffer.from('# 标题')});
 await assert.rejects(analyzeTemplateFamily(config,templateDir,{members:[{id:first.id,version:1,sha256:first.sha256}]}),/至少选择2份/);
 const second=await publish(templateDir,{meta:{name:'two.md',category:'x'},bytes:Buffer.from('# 标题')});
 const members=[first,second].map(x=>({id:x.id,version:x.version,sha256:x.sha256}));
 const a=await analyzeTemplateFamily(config,templateDir,{members});
 await assert.rejects(saveTemplateFamily(config,templateDir,{name:'bad',members,analysisId:a.analysisId,sections:[{candidateKey:'sec_forged',required:true}],exceptions:[],expectedRevision:0,confirm:true}),/候选/);
});
